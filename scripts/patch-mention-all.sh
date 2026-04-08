#!/bin/bash
# Patch openclaw-lark to support @所有人 detection via raw content fallback
# Run after every openclaw-lark upgrade

PARSE_JS=~/.openclaw/extensions/openclaw-lark/src/messaging/inbound/parse.js

if [ ! -f "$PARSE_JS" ]; then
  echo "❌ parse.js not found"
  exit 1
fi

if grep -q "Fallback: check raw content" "$PARSE_JS" 2>/dev/null; then
  echo "⏭️  Already patched"
  exit 0
fi

sed -i '' 's/let mentionAll = false;/let mentionAll = false;\
        \/\/ Fallback: check raw content for @_all text (some Feishu versions omit mentions array)\
        const rawContent = event.message.content ?? "";\
        if (rawContent.includes("@_all") || rawContent.includes("所有人")) {\
            mentionAll = true;\
        }/' "$PARSE_JS"

if grep -q "Fallback: check raw content" "$PARSE_JS"; then
  echo "✅ Patched successfully"
else
  echo "❌ Patch failed"
  exit 1
fi
