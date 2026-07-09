#!/usr/bin/env python3
# Fix line 81 in server/src/index.ts

line81 = "  const fsPath = normalize(join(STATIC_ROOT, sub, (rest === '/' || rest === '' || !rest) ? 'index.html' : rest));"

with open('/opt/stick-fight-party/server/src/index.ts', 'r') as f:
    lines = f.readlines()

lines[80] = line81 + '\n'

with open('/opt/stick-fight-party/server/src/index.ts', 'w') as f:
    f.writelines(lines)

print('Line 81 fixed successfully')