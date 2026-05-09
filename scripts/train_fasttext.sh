#!/usr/bin/env bash
set -euo pipefail

mkdir -p models

fasttext supervised \
  -input training/complaints.train.txt \
  -output models/complaints \
  -epoch 25 \
  -lr 1.0 \
  -wordNgrams 2

fasttext quantize \
  -input training/complaints.train.txt \
  -output models/complaints \
  -qnorm \
  -cutoff 100000

echo "Trained model: models/complaints.ftz"
