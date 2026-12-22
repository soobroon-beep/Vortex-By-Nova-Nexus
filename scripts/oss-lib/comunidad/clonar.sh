# $1 = owner/name
d=r/${1//\//__}; [ -d $d ] && exit 0
timeout 90 git -c core.symlinks=false clone -q --depth 1 --filter=blob:limit=400k https://github.com/$1 $d 2>/dev/null || { rm -rf $d; echo "NO $1"; }
