#!/bin/sh
# Builds dist/blinkit-wrapped.mcpb, the Claude Desktop add-on, from the skill's own code.
set -e
cd "$(dirname "$0")"
rm -rf server/skill && mkdir -p server/skill/scripts ../dist
rsync -a --exclude test ../skill/scripts/ server/skill/scripts/
rsync -a ../skill/assets server/skill/
npx -y @anthropic-ai/mcpb@2.1.2 pack . ../dist/blinkit-wrapped.mcpb
rm -rf server/skill
