// The few pieces of the Obsidian API the flow model uses, over an in-memory
// vault, enough to run FlowModel end to end in Node.
export class TAbstractFile {
  constructor(path) {
    this.path = path;
  }
}

export class TFile extends TAbstractFile {
  get basename() {
    return this.path.slice(this.path.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '');
  }

  get extension() {
    return this.path.slice(this.path.lastIndexOf('.') + 1);
  }
}

export class TFolder extends TAbstractFile {}

export const normalizePath = (p) => p.replace(/\/+/g, '/').replace(/^\/|\/$/g, '');

export function parseYaml(text) {
  const out = {};
  for (const line of text.split('\n')) {
    const m = /^([\w-]+):\s*(.*)$/.exec(line);
    if (!m) continue;
    let v = m[2].trim();
    if (v === 'true' || v === 'false') v = v === 'true';
    else if (/^-?\d+$/.test(v)) v = Number(v);
    else if (/^".*"$/.test(v)) v = v.slice(1, -1);
    out[m[1]] = v;
  }
  return out;
}

export const notices = [];
export class Notice {
  constructor(text) {
    notices.push(text);
  }
}

export function createApp(files) {
  const contents = new Map(Object.entries(files));
  const nodes = new Map();
  const fileAt = (path) => {
    if (!nodes.has(path)) nodes.set(path, new TFile(path));
    return nodes.get(path);
  };
  const folders = () => {
    const set = new Set();
    for (const p of contents.keys()) {
      const parts = p.split('/');
      for (let i = 1; i < parts.length; i++) set.add(parts.slice(0, i).join('/'));
    }
    return set;
  };
  const frontmatterOf = (text) => {
    const m = /^---\n([\s\S]*?)\n---/.exec(text);
    return m ? parseYaml(m[1]) : undefined;
  };
  const listeners = [];

  const vault = {
    contents,
    getAbstractFileByPath: (p) => (contents.has(p) ? fileAt(p) : folders().has(p) ? new TFolder(p) : null),
    getMarkdownFiles: () => [...contents.keys()].filter((p) => p.endsWith('.md')).map(fileAt),
    cachedRead: async (f) => contents.get(f.path),
    read: async (f) => contents.get(f.path),
    modify: async (f, text) => contents.set(f.path, text),
    create: async (p, text) => {
      if (contents.has(p)) throw new Error(`exists: ${p}`);
      contents.set(p, text);
      return fileAt(p);
    },
    createFolder: async () => {},
    process: async (f, fn) => {
      const next = fn(contents.get(f.path));
      contents.set(f.path, next);
      return next;
    }
  };

  const metadataCache = {
    getFileCache: (f) => (contents.has(f.path) ? { frontmatter: frontmatterOf(contents.get(f.path)) } : null),
    getFirstLinkpathDest: (name) => {
      const hit = [...contents.keys()].find((p) => p.endsWith(`/${name}.md`) || p === `${name}.md`);
      return hit ? fileAt(hit) : null;
    }
  };

  const fileManager = {
    renameFile: async (f, newPath) => {
      const oldPath = f.path;
      contents.set(newPath, contents.get(oldPath));
      contents.delete(oldPath);
      nodes.delete(oldPath);
      f.path = newPath;
      nodes.set(newPath, f);
      for (const l of listeners) await l(f, oldPath);
    },
    processFrontMatter: async () => {}
  };

  return { vault, metadataCache, fileManager, onRename: (l) => listeners.push(l) };
}
