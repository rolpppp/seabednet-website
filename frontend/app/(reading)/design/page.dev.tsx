"use client";

import { useState, type ReactNode } from "react";
import { PageTitle } from "@/components/layout/page-title";
import { ImageWell } from "@/components/media/image-well";
import { SwipeCompare } from "@/components/media/swipe-compare";
import { Footnote } from "@/components/research/footnote";
import { Pending } from "@/components/research/pending";
import { SourceLine } from "@/components/research/source-line";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/*
  Style reference (US4). It exists only when NODE_ENV is not "production" (next.config.ts pageExtensions) and is not
  linked from the nav. Everything here uses token utilities; swatches reference the CSS variables, never a literal.
  The sample labels and numbers are placeholders, not results (Constitution Art. I).
*/

const TYPES = [
  ["display", "text-display", "Display 48 / 56 serif"],
  ["h1", "text-h1", "Heading 1 36 / 44 serif"],
  ["h2", "text-h2", "Heading 2 28 / 36"],
  ["h3", "text-h3", "Heading 3 21 / 28"],
  ["h4", "text-h4", "Heading 4 17 / 24"],
  ["body", "text-body", "Body 16 / 25"],
  ["body-long", "text-body-long", "Long-form body 17 / 28"],
  ["small", "text-small", "Small 14 / 20"],
  ["caption", "text-caption", "Caption 12 / 17"],
  ["data", "text-data", "Data 14 / 20, tabular 1234567"],
  ["code", "text-code", "Code 13 / 19 example_run_a"],
] as const;

const SWATCHES = [
  ["--ds-bg", "bg-(--ds-bg)"],
  ["--ds-surface", "bg-(--ds-surface)"],
  ["--ds-subtle", "bg-(--ds-subtle)"],
  ["--ds-border", "bg-(--ds-border)"],
  ["--ds-text", "bg-(--ds-text)"],
  ["--ds-text-2", "bg-(--ds-text-2)"],
  ["--ds-muted", "bg-(--ds-muted)"],
  ["--ds-ocean", "bg-(--ds-ocean)"],
  ["--ds-ocean-soft", "bg-(--ds-ocean-soft)"],
  ["--ds-amber", "bg-(--ds-amber)"],
  ["--ds-amber-soft", "bg-(--ds-amber-soft)"],
  ["--ds-success", "bg-(--ds-success)"],
  ["--ds-error", "bg-(--ds-error)"],
  ["--ds-info", "bg-(--ds-info)"],
  ["--ds-ws-bg", "bg-(--ds-ws-bg)"],
  ["--ds-ws-surface", "bg-(--ds-ws-surface)"],
  ["--ds-ws-subtle", "bg-(--ds-ws-subtle)"],
  ["--ds-ws-border", "bg-(--ds-ws-border)"],
  ["--ds-ws-text", "bg-(--ds-ws-text)"],
  ["--ds-ws-text-2", "bg-(--ds-ws-text-2)"],
  ["--ds-ws-muted", "bg-(--ds-ws-muted)"],
  ["--ds-ws-ocean", "bg-(--ds-ws-ocean)"],
  ["--ds-ws-ocean-soft", "bg-(--ds-ws-ocean-soft)"],
  ["--ds-ws-amber", "bg-(--ds-ws-amber)"],
  ["--ds-well", "bg-(--ds-well)"],
] as const;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-t border-border py-8">
      <h2 className="text-h3 text-foreground">{title}</h2>
      {children}
    </section>
  );
}

const Row = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center gap-3">{children}</div>;

/** Flat grey placeholder content for the image wells (no image, no teal). */
const Plate = ({ label }: { label: string }) => (
  <div className="flex size-full items-center justify-center bg-(--ds-ws-subtle) text-caption text-(--ds-ws-text-2)">{label}</div>
);

export default function Page() {
  const [threshold, setThreshold] = useState(5);
  const [on, setOn] = useState(true);
  const [off, setOff] = useState(false);

  return (
    <>
      <PageTitle note="Style reference. Development only; not linked from the site.">Design</PageTitle>

      <Section title="Type scale">
        {TYPES.map(([name, cls, text]) => (
          <p key={name} data-type={name} className={`${cls} text-foreground`}>
            {text}
          </p>
        ))}
      </Section>

      <Section title="Tokens">
        <ul className="grid grid-cols-2 gap-3">
          {SWATCHES.map(([name, cls]) => (
            <li key={name} data-swatch={name} className="flex items-center gap-3 text-caption text-muted-foreground">
              <span aria-hidden="true" className={`size-8 shrink-0 rounded-tag border border-border ${cls}`} />
              <code className="font-mono text-code">{name}</code>
            </li>
          ))}
        </ul>
        <Row>
          <span className="rounded-tag bg-secondary px-2 py-1 text-caption">radius tag</span>
          <span className="rounded-control bg-secondary px-2 py-1 text-caption">radius control</span>
          <span className="rounded-card bg-secondary px-2 py-1 text-caption">radius card</span>
          <span className="rounded-well bg-secondary px-2 py-1 text-caption">radius well</span>
          <span className="rounded-card bg-popover px-2 py-1 text-caption shadow-pop">pop shadow</span>
        </Row>
      </Section>

      <Section title="Buttons">
        <Row>
          <Button data-demo="btn-primary">Primary</Button>
          <Button variant="secondary" data-demo="btn-secondary">Secondary</Button>
          <Button variant="text" data-demo="btn-text">Text</Button>
          <Button variant="text" arrow data-demo="btn-arrow">Text with arrow</Button>
          <Button size="sm" data-demo="btn-sm">Small</Button>
          <Button disabled data-demo="btn-disabled">Disabled</Button>
        </Row>
      </Section>

      <Section title="Input">
        <div className="flex max-w-80 flex-col gap-3">
          <Input aria-label="Example input" placeholder="Placeholder text" data-demo="input" />
          <Input aria-label="Example disabled input" placeholder="Disabled" disabled data-demo="input-disabled" />
        </div>
      </Section>

      <Section title="Tabs">
        <Tabs defaultValue="one">
          <TabsList aria-label="Example views">
            <TabsTrigger value="one">Chart</TabsTrigger>
            <TabsTrigger value="two">Table</TabsTrigger>
            <TabsTrigger value="three">Sources</TabsTrigger>
          </TabsList>
          <TabsContent value="one" className="text-small">First panel</TabsContent>
          <TabsContent value="two" className="text-small">Second panel</TabsContent>
          <TabsContent value="three" className="text-small">Third panel</TabsContent>
        </Tabs>
      </Section>

      <Section title="Badges">
        <Row>
          <Badge status="ready" data-demo="badge-ready">Ready</Badge>
          <Badge status="processing" data-demo="badge-processing">Processing</Badge>
          <Badge status="failed" data-demo="badge-failed">Failed</Badge>
          <Badge status="neutral" data-demo="badge-neutral">Dataset</Badge>
          <Badge status="null" data-demo="badge-null">No detectable difference</Badge>
        </Row>
      </Section>

      <Section title="Table">
        <Table label="Example table">
          <TableHeader>
            <TableRow>
              <TableHead rowSpan={2}>Variant</TableHead>
              <TableHead group colSpan={2}>Group one</TableHead>
              <TableHead group colSpan={2}>Group two</TableHead>
            </TableRow>
            <TableRow>
              <TableHead numeric>Column one</TableHead>
              <TableHead numeric>Column two</TableHead>
              <TableHead numeric>Column three</TableHead>
              <TableHead numeric>Column four</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>Example A</TableCell>
              <TableCell numeric strong>12</TableCell>
              <TableCell numeric>7</TableCell>
              <TableCell numeric muted>11</TableCell>
              <TableCell numeric muted>6</TableCell>
            </TableRow>
            <TableRow>
              <TableCell>Example B</TableCell>
              <TableCell numeric>9</TableCell>
              <TableCell numeric>5</TableCell>
              <TableCell numeric muted>8</TableCell>
              <TableCell numeric muted><Pending>Pending export</Pending></TableCell>
            </TableRow>
          </TableBody>
        </Table>
        <div data-demo="source-line">
          <SourceLine runs={["example_run_a", "example_run_b"]} seeds={3} split="test" />
        </div>
      </Section>

      <Section title="Footnote, pending, collapsible">
        <p className="text-body-long text-foreground">
          This sentence carries one provenance marker
          <Footnote marker={1} summary="Example summary of where this claim comes from" runs={["example_run_a", "example_run_b"]} />
          so the source is one hover, focus or tap away.
        </p>
        <Row>
          <span data-demo="pending"><Pending>Pending export</Pending></span>
          <span data-demo="pending-disabled"><Pending disabled>Pending ablation</Pending></span>
        </Row>
        <div data-demo="collapsible">
          <Collapsible summary="Example classes" count={3}>
            <p className="text-muted-foreground">Collapsed content opens with height and opacity over 220 ms.</p>
          </Collapsible>
        </div>
      </Section>

      <Section title="Slider and switch">
        <div className="flex max-w-80 flex-col gap-4">
          <Slider label="Example threshold" value={threshold} onChange={setThreshold} min={0} max={10} step={1} data-demo="slider" />
          <Switch label="Switch off" checked={off} onCheckedChange={setOff} data-demo="switch" />
          <Switch label="Switch on" checked={on} onCheckedChange={setOn} data-demo="switch-on" />
        </div>
      </Section>

      <Section title="Image well and swipe comparison">
        <div className="grid gap-4 sm:grid-cols-2">
          <div data-demo="image-well">
            <ImageWell description="Example neutral well with a placeholder plate">
              <Plate label="Image" />
            </ImageWell>
          </div>
          <ImageWell description="Example well while a run is in progress" running overlay={<Plate label="Overlay dimmed" />}>
            <Plate label="Image" />
          </ImageWell>
        </div>
        <div data-demo="swipe-compare">
          <SwipeCompare before={<Plate label="Before" />} after={<Plate label="After" />} label="Compare example image and output" />
        </div>
      </Section>

      <Section title="Workspace (.ws) sample">
        <div className="ws flex flex-col gap-4 rounded-well p-4">
          <p className="text-small text-muted-foreground">The same components with the workspace values.</p>
          <Row>
            <Button>Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="text">Text</Button>
            <Badge status="ready">Ready</Badge>
            <Badge status="processing">Processing</Badge>
          </Row>
          <Input aria-label="Example workspace input" placeholder="Placeholder text" className="max-w-80" />
        </div>
      </Section>
    </>
  );
}
