import sys
sys.stdout.reconfigure(encoding='utf-8')

with open('src-tauri/src/session_recorder.rs', 'rb') as f:
    data = f.read()

# The problematic line has ""quote"" which is parsed as prefix "quote" in Rust 2021
# We need to replace it with ""quote""

# Line 1: <script> expected value
old1 = b'        assert_eq!(html_escape("<script>"), "<script>");'
new1 = b'        assert_eq!(html_escape("<script>"), "<script>");'

# Line 2: a & b expected value
old2 = b'        assert_eq!(html_escape("a & b"), "a & b");'
new2 = b'        assert_eq!(html_escape("a & b"), "a & b");'

# Line 3: quote expected value - the problematic one
old3 = b'        assert_eq!(html_escape("\\"quote\\""), ""quote"");'
new3 = b'        assert_eq!(html_escape("\\"quote\\""), ""quote"");'

changes = 0
if old1 in data:
    data = data.replace(old1, new1)
    changes += 1
    print('Fixed line 1')
else:
    print('Line 1 not found')

if old2 in data:
    data = data.replace(old2, new2)
    changes += 1
    print('Fixed line 2')
else:
    print('Line 2 not found')

if old3 in data:
    data = data.replace(old3, new3)
    changes += 1
    print('Fixed line 3')
else:
    print('Line 3 not found')
    # Debug: find the quote line
    idx = data.find(b'quote')
    print('Context around quote:')
    print(data[idx-60:idx+80])

if changes > 0:
    with open('src-tauri/src/session_recorder.rs', 'wb') as f:
        f.write(data)
    print(f'Total changes: {changes}')
else:
    print('No changes made')
