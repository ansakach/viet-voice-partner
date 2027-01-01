import re

path = "src/app/api/chat/route.ts"
with open(path, "r") as f:
    content = f.read()

content = content.replace(
    '"claude-3-5-haiku-20241022"',
    '"claude-haiku-4-5"'
)

with open(path, "w") as f:
    f.write(content)

print("Done. Model updated to claude-haiku-4-5")
