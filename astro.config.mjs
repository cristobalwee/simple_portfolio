import { defineConfig } from 'astro/config';

// Open external links (http/https) in a new tab; keep internal links in the same tab.
function rehypeExternalLinksNewTab() {
  return (tree) => {
    const visit = (node) => {
      if (
        node.type === 'element' &&
        node.tagName === 'a' &&
        typeof node.properties?.href === 'string' &&
        /^https?:\/\//.test(node.properties.href)
      ) {
        node.properties.target = '_blank';
        node.properties.rel = 'noreferrer';
      }
      if (node.children) node.children.forEach(visit);
    };
    visit(tree);
  };
}

// Turn a standalone markdown image into a <figure>, using its alt text as a
// <figcaption> rendered underneath.
function rehypeImageFigures() {
  return (tree) => {
    const visit = (node) => {
      if (!node.children) return;
      node.children = node.children.map((child) => {
        if (
          child.type === 'element' &&
          child.tagName === 'p' &&
          child.children.length === 1 &&
          child.children[0].type === 'element' &&
          child.children[0].tagName === 'img'
        ) {
          const img = child.children[0];
          const alt =
            typeof img.properties?.alt === 'string' ? img.properties.alt : '';
          const figureChildren = [img];
          if (alt) {
            figureChildren.push({
              type: 'element',
              tagName: 'figcaption',
              properties: {},
              children: [{ type: 'text', value: alt }],
            });
          }
          return {
            type: 'element',
            tagName: 'figure',
            properties: {},
            children: figureChildren,
          };
        }
        return child;
      });
      node.children.forEach(visit);
    };
    visit(tree);
  };
}

// Wrap text blocks in a mask (see `.mask` in base.css) so prose rises into
// view like every other text on the site. Runs after figures are built.
const MASKED = new Set(['p', 'h2', 'h3', 'h4', 'li', 'figcaption']);
const BLOCKS = new Set(['p', 'ul', 'ol', 'blockquote', 'figure', 'pre']);
function rehypeMaskedText() {
  return (tree) => {
    const visit = (node) => {
      if (!node.children) return;
      const wrappable =
        node.type === 'element' &&
        MASKED.has(node.tagName) &&
        !node.children.some((c) => c.type === 'element' && BLOCKS.has(c.tagName));
      if (wrappable) {
        const cls = node.properties.className ?? [];
        node.properties.className = [...cls, 'mask'];
        node.children = [
          { type: 'element', tagName: 'span', properties: { className: ['mask__in'] }, children: node.children },
        ];
        return;
      }
      node.children.forEach(visit);
    };
    visit(tree);
  };
}

export default defineConfig({
  site: 'https://cristobalgrana.me',
  output: 'static',
  // Detail routes are tiny HTML documents; prefetching them keeps the
  // canvas → detail transition instant. Islands opt into `viewport`.
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
  markdown: {
    rehypePlugins: [rehypeExternalLinksNewTab, rehypeImageFigures, rehypeMaskedText],
  },
});
