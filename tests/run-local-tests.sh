#!/bin/sh
set -eu
node tests/database-rules.test.mjs
node tests/classroom-flow.test.mjs
