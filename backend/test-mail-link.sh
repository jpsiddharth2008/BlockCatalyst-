#!/usr/bin/env bash
# Prints the link from the newest test email sent to someone. Usage: bash test-mail-link.sh asha@example.test
box=http://127.0.0.1:54324/api/v1
id=$(curl -s "$box/search?query=to:$1" | grep -o '"ID":"[^"]*"' | head -1 | cut -d'"' -f4)
curl -s "$box/message/$id" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log((JSON.parse(s).HTML.match(/href="([^"]+)"/)||[])[1].replace(/&amp;/g,"&")))'
