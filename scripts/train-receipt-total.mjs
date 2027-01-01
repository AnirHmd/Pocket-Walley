import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { reconstructRows } from '../src/services/ocr/rowReconstructor.ts';
import { parseCanadianReceipt } from '../src/services/ocr/canadianReceipt.ts';
import {
  rankReceiptTotals,
  receiptTotalCandidates,
  suggestReceiptTotal,
} from '../src/services/ocr/receiptTotal.ts';

function prepare(file) {
  const receipts = readFileSync(file, 'utf8')
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  return receipts
    .map((receipt) => {
      let { lines, totalCents, group } = receipt;
      if (receipt.words && receipt.bboxes) {
        const blocks = receipt.words.map((text, index) => {
          const [left, top, right, bottom] = receipt.bboxes[index];
          const boundingBox = { left, top, width: right - left, height: bottom - top };
          return { lines: [{ text, boundingBox }] };
        });
        lines = reconstructRows(blocks);
        if (receipt.entities) {
          totalCents = Math.round(Number(receipt.entities.total.replace(/,/g, '').trim()) * 100);
          group = receipt.entities.company;
        }
      }
      if (!group || !Array.isArray(lines) || !Number.isSafeInteger(totalCents) || totalCents <= 0) {
        return null;
      }
      return {
        lines,
        totalCents,
        group: group
          .normalize('NFKD')
          .toLowerCase()
          .replace(/[^\p{L}\p{N}]+/gu, ''),
        candidates: receiptTotalCandidates(lines),
      };
    })
    .filter(Boolean);
}

function train(trainingPath, testPath, outputPath) {
  const heldOut = prepare(testPath);
  const testGroups = new Set(heldOut.map(({ group }) => group));
  const pool = prepare(trainingPath).filter(({ group }) => !testGroups.has(group));
  const isValidation = ({ group }) => createHash('sha256').update(group).digest()[0] < 51;
  const validation = pool.filter(isValidation);
  const training = pool.filter((record) => !isValidation(record));
  const trainable = training
    .map(({ candidates, totalCents }) => ({
      candidates: candidates.filter((candidate) => !candidate.excluded),
      totalCents,
    }))
    .filter(
      ({ candidates, totalCents }) =>
        candidates.some(({ cents }) => cents === totalCents) &&
        candidates.some(({ cents }) => cents !== totalCents)
    );
  if (!trainable.length || !validation.length || !heldOut.length) {
    throw new Error(
      'Training, validation, and test sets must contain usable distinct merchant groups.'
    );
  }

  // Listwise linear ranker. Maximize the probability assigned to occurrences of
  // the annotated total among the amounts printed on each receipt.
  const weights = trainable[0].candidates[0].features.map(() => 0);
  for (let step = 0; step < 500; step++) {
    const gradient = weights.map((weight) => -0.003 * weight);
    for (const { candidates, totalCents } of trainable) {
      const scores = candidates.map(({ features }) =>
        features.reduce((sum, value, index) => sum + value * weights[index], 0)
      );
      const maxScore = Math.max(...scores);
      const probabilities = scores.map((score) => Math.exp(score - maxScore));
      const sum = probabilities.reduce((acc, value) => acc + value, 0);
      const positiveSum = probabilities.reduce(
        (acc, value, index) => (candidates[index].cents === totalCents ? acc + value : acc),
        0
      );
      candidates.forEach(({ features, cents }, index) => {
        const probability = probabilities[index];
        const error = (cents === totalCents ? probability / positiveSum : 0) - probability / sum;
        features.forEach((feature, featureIndex) => {
          gradient[featureIndex] += (error * feature) / trainable.length;
        });
      });
    }
    gradient.forEach((value, index) => {
      weights[index] += 0.7 * value;
    });
  }

  function compare(records, model) {
    const measures = {
      receipts: records.length,
      totalPresentAmongCandidates: 0,
      exactLabel: { correct: 0, wrong: 0, absent: 0 },
      modelTopRank: { correct: 0, wrong: 0, absent: 0 },
      exactLabelThenModel: { correct: 0, wrong: 0, absent: 0 },
    };
    for (const { candidates, lines, totalCents } of records) {
      const exact = candidates.find(({ exactLabel }) => exactLabel);
      const [ranked] = rankReceiptTotals(candidates, model.weights);
      const fallback = exact ?? suggestReceiptTotal(lines, model);
      if (candidates.some(({ cents }) => cents === totalCents))
        measures.totalPresentAmongCandidates++;
      for (const [name, candidate] of [
        ['exactLabel', exact],
        ['modelTopRank', ranked],
        ['exactLabelThenModel', fallback],
      ]) {
        measures[name][
          !candidate ? 'absent' : candidate.cents === totalCents ? 'correct' : 'wrong'
        ]++;
      }
    }
    return measures;
  }

  // Choose the threshold using validation only. Prefer the largest recovery
  // count at a minimum 95% precision on newly supplied totals.
  let minimumGap = Number.MAX_VALUE;
  let recoveries = 0;
  for (let step = 0; step <= 80; step++) {
    const gap = step / 10;
    const { exactLabel, exactLabelThenModel } = compare(validation, { weights, minimumGap: gap });
    const correct = exactLabelThenModel.correct - exactLabel.correct;
    const wrong = exactLabelThenModel.wrong - exactLabel.wrong;
    if (correct > recoveries && correct / (correct + wrong) >= 0.95) {
      recoveries = correct;
      minimumGap = gap;
    }
  }

  const model = { weights: weights.map((weight) => Number(weight.toFixed(8))), minimumGap };

  console.log(
    JSON.stringify(
      {
        trainingReceipts: training.length,
        trainingReceiptsWithPositiveAndNegativeCandidates: trainable.length,
        validation: compare(validation, model),
        test: compare(heldOut, model),
        applicationParser: {
          validation: compareParser(validation, model),
          test: compareParser(heldOut, model),
        },
      },
      null,
      2
    )
  );
  writeFileSync(outputPath, JSON.stringify(model, null, 2) + '\n');
}

function compareParser(records, model) {
  const rules = { correct: 0, wrong: 0, absent: 0 };
  const guardedModel = { correct: 0, wrong: 0, absent: 0 };
  for (const { lines, totalCents } of records) {
    for (const [scores, configuration] of [
      [rules, undefined],
      [guardedModel, model],
    ]) {
      const { total } = parseCanadianReceipt(lines, configuration);
      scores[
        total === null ? 'absent' : Math.round(total * 100) === totalCents ? 'correct' : 'wrong'
      ]++;
    }
  }
  return { rules, guardedModel };
}

const [first, second, third] = process.argv.slice(2);
if (!first || !second || !third) {
  throw new Error(
    'Usage: tsx scripts/train-receipt-total.mjs train.jsonl test.jsonl model.json\n' +
      '   or: tsx scripts/train-receipt-total.mjs --evaluate receipts.jsonl model.json'
  );
}

if (first === '--evaluate') {
  const records = prepare(second);
  const model = JSON.parse(readFileSync(third, 'utf8'));
  if (!records.length) throw new Error('No usable receipts to evaluate.');
  console.log(
    JSON.stringify({ receipts: records.length, ...compareParser(records, model) }, null, 2)
  );
} else {
  train(first, second, third);
}
