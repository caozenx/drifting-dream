# 同一处从早到晚：zsh tests/hours.sh <s> <天气> <日期> 时辰… → tests/out/sheet.png
cd ${0:A:h}/..; s=$1; w=$2; export NOW=$3 VW=900 VH=500; shift 3; L=(a b c d e f g h i j k l); i=1; J=(); for h in $@; do J+=("$L[$i]:$s:$h:$w"); i=$((i+1)); done; rm -f tests/out/sp_[a-l].jpg
for k in 1 4 7 10; do [ $k -le $#J ] && (timeout 60 node tests/spots.mjs ${J[$k,$((k+2))]} &) ; done; while pgrep -f "node tests/spots.mjs" >/dev/null; do sleep 0.5; done; python3 tests/sheet.py 'tests/out/sp_[a-l].jpg' 3 620
