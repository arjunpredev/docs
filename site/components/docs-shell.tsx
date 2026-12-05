import type { ReactNode } from 'react';
import { DocsLayout } from 'fumadocs-ui/layouts/notebook';
import type { LinkItemType } from 'fumadocs-ui/layouts/shared';
import { docsJson } from '@/lib/docs-config';
import { getTree } from '@/lib/tree';
import { AskAITrigger } from '@/components/ask-ai';

/** Same lockup as the pre.dev header: the brain mark at 34x24 and the name in Inter, in the text color. */
function Logo() {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-normal">
      {docsJson.name}
      <span className="text-fd-muted-foreground"> / </span>
      docs
    </span>
  );
}

/** The docs chrome (navbar, tabs, sidebar), shared by every page and the 404 page. */
export function DocsShell({ children }: { children: ReactNode }) {
  const links: LinkItemType[] = (docsJson.navbar?.links ?? []).map((link) => ({
    text: `[${link.label.toLowerCase()}]`,
    url: link.href,
    external: /^https?:\/\//.test(link.href),
    active: 'none',
  }));
  links.unshift({ type: 'custom', on: 'nav', children: <AskAITrigger /> });
  const primary = docsJson.navbar?.primary;
  if (primary) {
    links.push({
      type: 'custom',
      on: 'nav',
      children: (
        <a
          href={primary.href}
          target="_blank"
          rel="noreferrer noopener"
          className="lab-bl shrink-0 whitespace-nowrap text-sm"
        >
          [{primary.label.toLowerCase()}]
        </a>
      ),
    });
    links.push({ text: primary.label, url: primary.href, external: true, on: 'menu' });
  }

  return (
    <DocsLayout
      tree={getTree()}
      tabMode="navbar"
      nav={{ title: <Logo />, url: '/overview', mode: 'top' }}
      links={links}
      themeSwitch={{ enabled: false }}
    >
      {children}
    </DocsLayout>
  );
}
