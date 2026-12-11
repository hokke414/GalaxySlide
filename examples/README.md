# Examples

- `hello.glx` — a small two-slide deck that shows the markup.
- `demo.glx` — the full 9-slide demo (templates, code, table, image, notes).

Open them in the desktop app, or inspect from the terminal:

```bash
npm run glx -- info examples/hello.glx
npm run glx -- html examples/hello.glx -o /tmp/hello.html
```

Try editing a text block by hand and running `validate`. The desktop app will auto-reload if the file is open and has no unsaved changes.
