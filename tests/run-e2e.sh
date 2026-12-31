#!/bin/sh
# Runs the four app journeys side by side. Logs go to $TMPDIR.
T=${TMPDIR:-/tmp}; for x in ${*:-A B C D}; do (timeout 75 node tests/e2e.mjs $x > $T/e2e_$x.log 2>&1; echo "exit $?" >> $T/e2e_$x.log) & done; wait
for x in ${*:-A B C D}; do grep -vE '^\s+at |^\s*$|\[2m|node:internal|triggerUncaught|\^' $T/e2e_$x.log | cut -c1-400 | tail -${LINES_MAX:-14}; done
