#!/bin/sh
# Wszystkie noce równolegle, po 10 naraz.
cd "$(dirname "$0")/.." && seq 1 10 | xargs -P 10 -I{} sh -c "node test/playtest.js {} ${1:-3} > test/.n{}.log 2>&1"
node test/net.js || exit 1
cat test/.n[1-9].log test/.n10.log | grep -v "^średnio"; rm test/.n*.log
