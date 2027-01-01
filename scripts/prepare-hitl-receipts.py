"""Convert the Humans in the Loop Supervisely archive to local training JSONL."""

import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import tarfile
import unicodedata


MONEY = re.compile(r"(?<!\w)(-?(?:\d{1,3}(?:[., ]\d{3})+|\d+))\s*[.,]\s*(\d{2})(?!\d)")


def signature(text):
    return "".join(
        char for char in unicodedata.normalize("NFKD", text.casefold()) if char.isalpha()
    )


def read_receipts(archive_path):
    seen_images = set()
    seen_transcripts = set()
    retained = []
    stats = Counter()
    with tarfile.open(archive_path) as archive:
        for member in archive:
            path = PurePosixPath(member.name)
            if not member.isfile() or path.parent.name != "ann" or path.suffix != ".json":
                continue

            stats["annotations"] += 1
            data = json.load(archive.extractfile(member))
            annotations = []
            totals = set()
            merchant = []
            for obj in data["objects"]:
                tags = {tag["name"]: tag.get("value") for tag in obj["tags"]}
                text = (tags.get("Transcription") or "").strip()
                if not text:
                    continue
                text = " ".join(text.split())
                category = tags.get("Category")
                if category == "Total":
                    amounts = list(MONEY.finditer(text))
                    if amounts:
                        whole, fraction = amounts[-1].groups()
                        digits = re.sub(r"[., ]", "", whole)
                        sign = -1 if whole.startswith("-") else 1
                        cents = int(digits) * 100 + sign * int(fraction)
                        totals.add(cents)
                (left, top), (right, bottom) = obj["points"]["exterior"]
                if left >= right or top >= bottom:
                    continue
                annotations.append((text, [left, top, right, bottom]))
                if category == "Business name":
                    merchant.append((top, left, text))

            if not totals:
                stats["no_annotated_amount"] += 1
                continue
            if not annotations:
                stats["no_valid_boxes"] += 1
                continue
            if len(totals) != 1 or min(totals) <= 0:
                stats["ambiguous_or_non_positive_total"] += 1
                continue
            group = signature(" ".join(name for _, _, name in sorted(merchant)))
            if not group:
                stats["missing_merchant"] += 1
                continue

            image_path = str(path.parent.parent / "img" / path.name.removesuffix(".json"))
            image = archive.getmember(image_path)
            if not image.isfile():
                raise ValueError(f"Expected a regular image file for {path.name}")
            digest = hashlib.sha256(archive.extractfile(image).read()).hexdigest()
            transcript = tuple(sorted(text.casefold() for text, _ in annotations))
            if digest in seen_images or transcript in seen_transcripts:
                stats["duplicate"] += 1
                continue
            seen_images.add(digest)
            seen_transcripts.add(transcript)

            words, boxes = zip(*annotations)
            retained.append(
                {
                    "id": path.name.removesuffix(".json"),
                    "group": group,
                    "totalCents": totals.pop(),
                    "words": words,
                    "bboxes": boxes,
                }
            )
    return retained, stats


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("output", type=Path, help="Local directory for the JSONL files")
    args = parser.parse_args()

    receipts, stats = read_receipts(args.archive)
    if not receipts:
        parser.error("No uniquely labeled totals with merchant groups were found")
    splits = {"all": receipts, "train": [], "test": []}
    for receipt in receipts:
        group_hash = hashlib.sha256(("hitl-test:" + receipt["group"]).encode("utf-8")).digest()
        splits["test" if group_hash[0] < 64 else "train"].append(receipt)

    args.output.mkdir(parents=True, exist_ok=True)
    for split, records in splits.items():
        with (args.output / f"{split}.jsonl").open("w", encoding="utf-8") as file:
            for record in records:
                file.write(json.dumps(record, ensure_ascii=False) + "\n")
    print(json.dumps({**stats, **{key: len(value) for key, value in splits.items()}}, indent=2))


if __name__ == "__main__":
    main()
