import sys

with open('src/main.rs', 'r') as f:
    content = f.read()

content = content.replace('s.replace(\'"\', """)', 's.replace(\'"\', """)')
content = content.replace('.replace(\'\\\'\', "\'")', '.replace(\'\\\'\', "'")')

with open('src/main.rs', 'w') as f:
    f.write(content)
