#!/usr/bin/env bash
# Orquesta 5 corridas consecutivas del E2E S5-15 y arma el resumen para Jira.
set -u
cd /tmp
mkdir -p s5-15-logs
RESUMEN=/tmp/s5-15-logs/resumen.txt
: > "$RESUMEN"
PASADAS=0
for i in 1 2 3 4 5; do
  LOG="/tmp/s5-15-logs/corrida-$i.log"
  INICIO=$(date -u +%Y-%m-%dT%H:%M:%S.%3NZ)
  SEC0=$(date +%s.%N)
  python3 s5-15-ordenes.py > "$LOG" 2>&1
  CODE=$?
  SEC1=$(date +%s.%N)
  DUR=$(awk -v a="$SEC0" -v b="$SEC1" 'BEGIN{printf "%.1f", b-a}')
  if [[ "$CODE" -eq 0 ]]; then EST=PASS; PASADAS=$((PASADAS+1)); else EST=FAIL; fi
  OKS=$(grep -c "  OK  " "$LOG")
  FLS=$(grep -c " FAIL " "$LOG")
  printf 'Corrida %s | inicio %s | duracion %ss | exit %s | %s | OK=%s FAIL=%s\n' \
    "$i" "$INICIO" "$DUR" "$CODE" "$EST" "$OKS" "$FLS" | tee -a "$RESUMEN"
done
echo "-----" | tee -a "$RESUMEN"
printf 'TOTAL PASADAS: %s/5\n' "$PASADAS" | tee -a "$RESUMEN"
