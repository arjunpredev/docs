import defaultMdxComponents from 'fumadocs-ui/mdx';
import type { MDXComponents } from 'mdx/types';
import { Children, isValidElement, type ComponentProps, type ReactNode } from 'react';
import * as mintlify from './mintlify';

function extractText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractText).join('');
  if (isValidElement<{ children?: ReactNode }>(node)) return extractText(node.props.children);
  return '';
}

function getTableHeaders(children: ReactNode): string[] {
  for (const section of Children.toArray(children)) {
    if (!isValidElement<{ children?: ReactNode }>(section) || section.type !== 'thead') continue;
    for (const row of Children.toArray(section.props.children)) {
      if (!isValidElement<{ children?: ReactNode }>(row)) continue;
      const cells = Children.toArray(row.props.children).filter(isValidElement);
      if (cells.length > 0) return cells.map((cell) => extractText(cell).trim().toLowerCase());
    }
  }
  return [];
}

function getFirstRowColCount(children: ReactNode): number {
  for (const section of Children.toArray(children)) {
    if (!isValidElement<{ children?: ReactNode }>(section)) continue;
    for (const row of Children.toArray(section.props.children)) {
      if (!isValidElement<{ children?: ReactNode }>(row)) continue;
      const cells = Children.toArray(row.props.children).filter(isValidElement);
      if (cells.length > 0) return cells.length;
    }
  }
  return 0;
}

export function DocsTable({ children, ...props }: ComponentProps<'table'>) {
  const headers = getTableHeaders(children);
  const cols = headers.length || getFirstRowColCount(children);
  const isSlashCommands =
    headers.length === 4 &&
    headers[0] === 'command' &&
    headers[1] === 'does' &&
    headers[2] === 'web' &&
    headers[3] === 'cli';
  const kind = isSlashCommands ? 'slash-commands' : undefined;

  return (
    <div className="docs-table-wrap relative my-6 overflow-x-auto prose-no-margin" data-table-kind={kind}>
      <table {...props} data-cols={cols > 0 ? String(cols) : undefined} data-table-kind={kind}>
        {children}
      </table>
    </div>
  );
}

export function getMDXComponents(components?: MDXComponents) {
  return {
    ...defaultMdxComponents,
    table: DocsTable,
    ...mintlify,
    ...components,
  } satisfies MDXComponents;
}

export const useMDXComponents = getMDXComponents;

declare global {
  type MDXProvidedComponents = ReturnType<typeof getMDXComponents>;
}
