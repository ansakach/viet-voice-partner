#!/usr/bin/env python3
"""Fix the Claude model name in the API route."""
import os, subprocess

project = os.path.expanduser("~/Downloads/viet-voice-partner")
path = os.path.join(project, "src/app/api/chat/route.ts")

with open(path, "r") as f:
    content = f.read()

content = content.replace(
    'model: "claude-haiku-3-5-20241022"',
    'model: "claude-3-5-haiku-20241022"'
)

with open(path, "w") as f:
    f.write(content)
print("✓ Fixed model name: claude-3-5-haiku-20241022")

os.chdir(project)
subprocess.run(["git", "add", "src/app/api/chat/route.ts"], check=True)
result = subprocess.run(
    ["git", "commit", "-m", "Fix Claude model name"],
    capture_output=True, text=True
)
print(result.stdout or result.stderr)

result = subprocess.run(["git", "push"], capture_output=True, text=True)
print(result.stdout)
print(result.stderr)
print("✓ Done! Vercel will rebuild.")
