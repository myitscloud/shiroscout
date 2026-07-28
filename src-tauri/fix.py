import sys

with open('src/main.rs', 'r') as f:
    content = f.read()

content = content.replace('s.replace(\'"\', """)\n     .replace(\'\\\'\', "\'")', 's.replace(\'"\', """)\n     .replace(\'\\\'\', "'")')

with open('src/main.rs', 'w') as f:
    f.write(content)
