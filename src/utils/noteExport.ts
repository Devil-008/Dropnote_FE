function nodeToMarkdown(node: Node, listDepth = 0): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent || '';
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return '';
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  const children = () =>
    Array.from(el.childNodes)
      .map((child) => nodeToMarkdown(child, listDepth))
      .join('');

  switch (tag) {
    case 'h1':
      return `# ${children().trim()}\n\n`;
    case 'h2':
      return `## ${children().trim()}\n\n`;
    case 'h3':
      return `### ${children().trim()}\n\n`;
    case 'p': {
      const inner = children().trim();
      return inner ? `${inner}\n\n` : '\n';
    }
    case 'br':
      return '\n';
    case 'strong':
    case 'b':
      return `**${children()}**`;
    case 'em':
    case 'i':
      return `*${children()}*`;
    case 's':
    case 'strike':
    case 'del':
      return `~~${children()}~~`;
    case 'code': {
      if (el.parentElement?.tagName.toLowerCase() === 'pre') {
        return el.textContent || '';
      }
      return `\`${el.textContent || ''}\``;
    }
    case 'pre': {
      const codeEl = el.querySelector('code');
      const cls = codeEl?.className || '';
      const langMatch = cls.match(/language-([a-zA-Z0-9_-]+)/);
      const lang = langMatch ? langMatch[1] : '';
      const rawCode = (codeEl ? codeEl.textContent : el.textContent) || '';
      return `\`\`\`${lang}\n${rawCode.replace(/\n$/, '')}\n\`\`\`\n\n`;
    }
    case 'blockquote': {
      const lines = children()
        .trim()
        .split('\n')
        .map((l) => `> ${l}`)
        .join('\n');
      return `${lines}\n\n`;
    }
    case 'ul': {
      const isTask = el.getAttribute('data-type') === 'taskList';
      const items = Array.from(el.children)
        .map((li) => {
          const indent = '  '.repeat(listDepth);
          if (isTask) {
            const checked = li.getAttribute('data-checked') === 'true';
            const inner = Array.from(li.childNodes)
              .filter((c) => !(c instanceof HTMLElement && c.tagName.toLowerCase() === 'label'))
              .map((c) => nodeToMarkdown(c, listDepth + 1))
              .join('')
              .trim();
            return `${indent}- [${checked ? 'x' : ' '}] ${inner}`;
          }
          const inner = Array.from(li.childNodes)
            .map((c) => nodeToMarkdown(c, listDepth + 1))
            .join('')
            .trim();
          return `${indent}- ${inner}`;
        })
        .join('\n');
      return listDepth === 0 ? `${items}\n\n` : `\n${items}`;
    }
    case 'ol': {
      const items = Array.from(el.children)
        .map((li, idx) => {
          const indent = '  '.repeat(listDepth);
          const inner = Array.from(li.childNodes)
            .map((c) => nodeToMarkdown(c, listDepth + 1))
            .join('')
            .trim();
          return `${indent}${idx + 1}. ${inner}`;
        })
        .join('\n');
      return listDepth === 0 ? `${items}\n\n` : `\n${items}`;
    }
    case 'a': {
      const href = el.getAttribute('href') || '';
      return `[${children()}](${href})`;
    }
    case 'hr':
      return '---\n\n';
    default:
      return children();
  }
}

export function htmlToMarkdown(html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html || '', 'text/html');
  const raw = Array.from(doc.body.childNodes)
    .map((n) => nodeToMarkdown(n, 0))
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return raw;
}

export function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
