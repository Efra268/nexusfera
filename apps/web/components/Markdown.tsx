'use client';
import { memo } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
// Many models write maths as \( \) and \[ \]; the parser only knows $.
const maths = (s: string) => s.split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/).map((x, i) => i % 2 ? x : x.replace(/\\\[([\s\S]+?)\\\]/g, (_, m) => `\n$$\n${m.trim()}\n$$\n`).replace(/\\\(([\s\S]+?)\\\)/g, (_, m) => `$${m}$`)).join('');
// Only safe link protocols survive, whatever the parser or plugins do (defence in depth).
const safeUrl = (url: string) => (/^(https?:|mailto:|#|\/|\.)/i.test(url.trim()) ? url : '');
export const Markdown = memo(function Markdown({ text }: { text: string }) {
  return <div className="md"><ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[[rehypeKatex, { throwOnError: false }]]} disallowedElements={['img']} urlTransform={safeUrl}
    components={{ a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer nofollow">{children}</a> }}>{maths(text)}</ReactMarkdown></div>;
});
