import json, sys
data = json.load(sys.stdin)
data.sort(key=lambda x: x['number'])
for issue in data:
    labels = ', '.join([l['name'] for l in issue.get('labels', [])])
    print(f"#{issue['number']}: {issue['title'][:120]} [{labels}]")
