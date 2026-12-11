// Mintlify component names used by the MDX in the repo root, mapped onto
// Fumadocs UI so the content renders without edits.
import { Callout } from 'fumadocs-ui/components/callout';
import { Card as FdCard, Cards } from 'fumadocs-ui/components/card';
import { Step as FdStep, Steps as FdSteps } from 'fumadocs-ui/components/steps';
import { Tab as FdTab, Tabs as FdTabs } from 'fumadocs-ui/components/tabs';
import { CodeBlockTab, CodeBlockTabs, CodeBlockTabsList, CodeBlockTabsTrigger } from 'fumadocs-ui/components/codeblock';
import { ArrowUpRight } from 'lucide-react';
import { Children, Fragment, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { NavIcon } from './icons';
import { mintlifySlug } from '../lib/slug.mjs';

export function Note({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <Callout type="info" title={title} className="callout-tinted">
      {children}
    </Callout>
  );
}

export function Info(props: { children: ReactNode; title?: string }) {
  return <Note {...props} />;
}

export function Warning({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <Callout type="warning" title={title} className="callout-tinted">
      {children}
    </Callout>
  );
}

export function Tip({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <Callout type="idea" title={title} className="callout-tinted">
      {children}
    </Callout>
  );
}

export function Check({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <Callout type="success" title={title} className="callout-tinted">
      {children}
    </Callout>
  );
}

export function Card({
  title,
  icon,
  href,
  cta,
  children,
}: {
  title: string;
  icon?: string;
  href?: string;
  cta?: string;
  children?: ReactNode;
}) {
  const external = href ? /^https?:\/\//.test(href) : false;
  if (cta) {
    const content = (
      <>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {icon ? (
              <span className="inline-flex size-7 shrink-0 items-center justify-center border border-fd-border bg-fd-background text-fd-foreground">
                <NavIcon name={icon} className="size-4" />
              </span>
            ) : null}
            <p className="m-0 text-sm font-semibold text-fd-foreground">{title}</p>
          </div>
          {children ? (
            <div className="mt-2.5 text-sm leading-relaxed text-fd-muted-foreground [&>p]:m-0">
              {children}
            </div>
          ) : null}
        </div>
        <span className="mt-4 inline-flex w-fit items-center justify-center gap-1.5 bg-white px-4 py-2 text-sm font-semibold text-black no-underline transition-colors group-hover:bg-[#e8e6e1]">
          <span>{cta}</span>
          {external ? <ArrowUpRight className="size-4 shrink-0" aria-hidden="true" /> : null}
        </span>
      </>
    );
    const cardClass =
      'group not-prose flex h-full flex-col justify-between border border-fd-border bg-fd-muted p-5 no-underline transition-colors hover:border-fd-foreground/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';
    if (href) {
      return (
        <a
          href={href}
          target={external ? '_blank' : undefined}
          rel={external ? 'noopener noreferrer' : undefined}
          className={cardClass}
        >
          {content}
        </a>
      );
    }
    return <div className={cardClass}>{content}</div>;
  }
  return (
    <FdCard title={title} href={href} external={external} icon={icon ? <NavIcon name={icon} /> : undefined}>
      {children}
    </FdCard>
  );
}

const gridCols: Record<number, string> = {
  1: 'sm:grid-cols-1',
  2: 'sm:grid-cols-2',
  3: 'sm:grid-cols-3',
  4: 'sm:grid-cols-4',
};

export function CardGroup({ cols = 2, children }: { cols?: number; children: ReactNode }) {
  return <Cards className={gridCols[cols] ?? gridCols[2]}>{children}</Cards>;
}

/** Framed call-to-action banner with a high-contrast white primary button. */
export function CallToAction({
  title,
  cta = 'Book a call',
  href,
  children,
}: {
  title: string;
  cta?: string;
  href: string;
  children?: ReactNode;
}) {
  const external = /^https?:\/\//.test(href);
  return (
    <div className="not-prose my-6 flex flex-col gap-4 border border-fd-border bg-fd-muted p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="m-0 text-sm font-semibold text-fd-foreground">{title}</p>
        {children ? (
          <div className="mt-1 text-sm leading-relaxed text-fd-muted-foreground [&>p]:m-0">
            {children}
          </div>
        ) : null}
      </div>
      <a
        href={href}
        target={external ? '_blank' : undefined}
        rel={external ? 'noopener noreferrer' : undefined}
        className="inline-flex shrink-0 items-center justify-center gap-1.5 self-start bg-white px-4 py-2.5 text-sm font-semibold text-black no-underline transition-colors hover:bg-[#e8e6e1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:self-center"
      >
        <span>{cta}</span>
        {external ? <ArrowUpRight className="size-4 shrink-0" aria-hidden="true" /> : null}
      </a>
    </div>
  );
}

export function Steps({ children }: { children: ReactNode }) {
  return <FdSteps>{children}</FdSteps>;
}

export function Step({ title, children }: { title?: string; children?: ReactNode }) {
  return (
    <FdStep>
      {title ? <p className="mt-0! mb-2! font-semibold text-fd-foreground">{title}</p> : null}
      {children}
    </FdStep>
  );
}

type TabElement = ReactElement<{ title?: string; children?: ReactNode }>;

// Every panel is rendered (inactive ones hidden by CSS) so the server HTML has
// all of them, and each panel's id is the anchor Mintlify gave the tab
// (#cursor, #node-js); opening the page with that hash selects the tab.
export function Tabs({ children }: { children: ReactNode }) {
  const tabs = Children.toArray(children).filter(isValidElement) as TabElement[];
  const items = tabs.map((tab, i) => tab.props.title ?? `Tab ${i + 1}`);
  return (
    <FdTabs items={items}>
      {tabs.map((tab, i) => (
        <FdTab key={items[i]} value={items[i]} id={mintlifySlug(items[i]) || undefined} forceMount>
          {tab.props.children}
        </FdTab>
      ))}
    </FdTabs>
  );
}

/** Only rendered through <Tabs>, which reads its props. */
export function Tab({ children }: { title?: string; children?: ReactNode }) {
  return <>{children}</>;
}

export function Frame({ children, caption }: { children: ReactNode; caption?: string }) {
  return (
    <figure className="my-6 overflow-hidden rounded-xl border p-2">
      {children}
      {caption ? <figcaption className="mt-2 text-center text-sm text-fd-muted-foreground">{caption}</figcaption> : null}
    </figure>
  );
}

type CodeElement = ReactElement<{ title?: string; 'data-language'?: string; className?: string }>;

/** Mintlify's <CodeGroup>: one tab per code block, labelled by the block's title. */
export function CodeGroup({ children }: { children: ReactNode }) {
  // MDX wraps each highlighted block in a Fragment
  const blocks = Children.toArray(children)
    .flatMap((child) =>
      isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment ? Children.toArray(child.props.children) : [child],
    )
    .filter(isValidElement) as CodeElement[];
  const used = new Set<string>();
  const tabs = blocks.map((block, i) => {
    const lang = block.props['data-language'] ?? block.props.className?.match(/language-(\S+)/)?.[1];
    let value = block.props.title ?? lang ?? `Tab ${i + 1}`;
    while (used.has(value)) value = `${value} `;
    used.add(value);
    return { value, block: cloneElement(block, { title: undefined }) };
  });
  if (tabs.length === 0) return null;
  return (
    <CodeBlockTabs defaultValue={tabs[0].value}>
      <CodeBlockTabsList>
        {tabs.map(({ value }) => (
          <CodeBlockTabsTrigger key={value} value={value}>
            {value.trim()}
          </CodeBlockTabsTrigger>
        ))}
      </CodeBlockTabsList>
      {tabs.map(({ value, block }) => (
        <CodeBlockTab key={value} value={value} forceMount className="data-[state=inactive]:hidden">
          {block}
        </CodeBlockTab>
      ))}
    </CodeBlockTabs>
  );
}
