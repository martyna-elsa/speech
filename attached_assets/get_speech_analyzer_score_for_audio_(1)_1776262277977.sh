#!/bin/bash
# Script to get Speech Analyzer analysis for 1 audio, logging in first to get a session token

# Replace with your Elsa app/SA account credentials and audio file path
EMAIL='charles@elsanow.io'
PASSWORD='xxxxxx'
AUDIO_FILE='/home/jorge/work/audios_test/macmillan_schools_issue.wav'

ENV='staging'  # 'staging' or 'prod'


if [ "$ENV" = 'prod' ]; then
  LOGIN_URL='https://pool.elsanow.io/user'
  SCORING_URL='https://pool.elsanow.io/api/v1/score_audio_plus_elsa'
else
  LOGIN_URL='https://staging.elsanow.co/user'
  SCORING_URL='https://silencer-stag.elsanow.co/api/v1/score_audio_plus_elsa'
fi
SYNC=True  # Wait for the result
RETURN_JSON=True  # Return JSON response with scores instead of results link

# 1. Login and capture the session token
echo "Logging in ($ENV)..."
SESSION=$(curl -s -X 'POST' "$LOGIN_URL/api/v1/account/login" \
  -H 'accept: application/json' \
  -H 'Content-Type: application/json' \
  -d "{\"email\": \"$EMAIL\",\"password\": \"$PASSWORD\"}" | jq -r '.session')

if [ -z "$SESSION" ] || [ "$SESSION" = "null" ]; then
  echo "Login failed: could not retrieve session token"
  exit 1
fi

echo "Session token obtained."

# The session_token header requires the 'ELSA ' prefix
SESSION_TOKEN="ELSA $SESSION"

# 2. Call score_audio_plus_elsa using the session token
echo "Calling score_audio_plus_elsa..."
RESPONSE=$(curl -s -X POST "$SCORING_URL" \
  -H "session_token: $SESSION_TOKEN" \
  -F "audio_file=@$AUDIO_FILE" \
  -F "sync=$SYNC" \
  -F "return_json=$RETURN_JSON")


# 3. Print key scores for each speaker
echo ""
echo "=== Scores Summary ==="
echo "$RESPONSE" | jq -r '
  .speakers[0] |
  "  EPS           : \(.metrics.general_scores.elsa.eps_score)",
  "  CEFR          : \(.metrics.general_scores.cefr.overall_cefr)",
  "  IELTS         : \(.metrics.general_scores.other_scores.ielts_score)",
  "  Pronunciation : \(.metrics.general_scores.elsa.pronunciation_score) [\(.metrics.general_scores.cefr.pronunciation_cefr)]",
  "  Intonation    : \(.metrics.general_scores.elsa.intonation_score) [\(.metrics.general_scores.cefr.intonation_cefr)]",
  "  Fluency       : \(.metrics.general_scores.elsa.fluency_score) [\(.metrics.general_scores.cefr.fluency_cefr)]",
  "  Grammar       : \(.metrics.general_scores.elsa.grammar_score) [\(.metrics.general_scores.cefr.grammar_cefr)]",
  "  Vocabulary    : \(.metrics.general_scores.elsa.vocabulary_score) [\(.metrics.general_scores.cefr.vocabulary_cefr)]"
'
