#!/usr/bin/env python3
# Fix Bun.serve to listen on IPv4

content = open('/opt/stick-fight-party/server/src/index.ts', 'r').read()

# Find the Bun.serve block and add hostname
old_block = """const bunServer = Bun.serve({
  port: SERVER_CONFIG.port,
  fetch: app.fetch,
});"""

new_block = """const bunServer = Bun.serve({
  hostname: '0.0.0.0',
  port: SERVER_CONFIG.port,
  fetch: app.fetch,
});"""

content = content.replace(old_block, new_block)

with open('/opt/stick-fight-party/server/src/index.ts', 'w') as f:
    f.write(content)

print('Fixed Bun.serve to listen on IPv4')