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
import { LayerToggles } from "@/components/predict/layer-toggles";
import { ModelPicker } from "@/components/predict/model-picker";
import { PredictButton } from "@/components/predict/predict-button";
import { ProblemMessage } from "@/components/predict/problem-message";
import { ResultList } from "@/components/predict/result-list";
import { ResultSkeleton } from "@/components/predict/result-skeleton";
import { StepList } from "@/components/predict/step-list";
import type { Find } from "@/lib/predict/finds";

/*
  Style reference (US4). It exists only when NODE_ENV is not "production" (next.config.ts pageExtensions) and is not
  linked from the nav. Everything here uses token utilities; swatches reference the CSS variables, never a literal.
  The sample labels and numbers are placeholders, not results (Constitution Art. I).
*/

// DS v5 section 5.1.
const TYPES = [
  ["count", "text-count", "7 animals found 44 / 44"],
  ["h1", "text-h1", "Heading 1 36 / 40"],
  ["title", "text-title", "Title 30 / 32"],
  ["h2", "text-h2", "Heading 2 26 / 30"],
  ["h3", "text-h3", "Heading 3 22 / 26"],
  ["h4", "text-h4", "Heading 4 17 / 24"],
  ["lead", "text-lead", "Lead 16 / 24"],
  ["body", "text-body", "Body 15 / 23"],
  ["body-long", "text-body-long", "Long-form body 17 / 28"],
  ["small", "text-small", "Small 14 / 20"],
  ["caption", "text-caption", "Caption 13 / 20"],
  ["micro", "text-micro", "Micro 12 / 17"],
  ["code", "text-code", "Code 12 / 18 example_run_a"],
  ["code-block", "text-code-block", "Code block 13 / 19 @thesis{example}"],
] as const;

// DS v5 sections 6.1, 6.2 and 8. Class names are written out so Tailwind generates them.
const SWATCHES = [
  ["--ds-bg", "bg-(--ds-bg)"],
  ["--ds-surface", "bg-(--ds-surface)"],
  ["--ds-subtle", "bg-(--ds-subtle)"],
  ["--ds-track", "bg-(--ds-track)"],
  ["--ds-border", "bg-(--ds-border)"],
  ["--ds-control-border", "bg-(--ds-control-border)"],
  ["--ds-control-border-hover", "bg-(--ds-control-border-hover)"],
  ["--ds-text", "bg-(--ds-text)"],
  ["--ds-text-2", "bg-(--ds-text-2)"],
  ["--ds-text-3", "bg-(--ds-text-3)"],
  ["--ds-accent", "bg-(--ds-accent)"],
  ["--ds-accent-hover", "bg-(--ds-accent-hover)"],
  ["--ds-accent-soft", "bg-(--ds-accent-soft)"],
  ["--ds-meter", "bg-(--ds-meter)"],
  ["--ds-meter-unsure", "bg-(--ds-meter-unsure)"],
  ["--ds-found", "bg-(--ds-found)"],
  ["--ds-worse", "bg-(--ds-worse)"],
  ["--ds-notice-bg", "bg-(--ds-notice-bg)"],
  ["--ds-notice-text", "bg-(--ds-notice-text)"],
  ["--ds-side-bg", "bg-(--ds-side-bg)"],
  ["--ds-side-surface", "bg-(--ds-side-surface)"],
  ["--ds-side-subtle", "bg-(--ds-side-subtle)"],
  ["--ds-side-border", "bg-(--ds-side-border)"],
  ["--ds-side-heading", "bg-(--ds-side-heading)"],
  ["--ds-side-text", "bg-(--ds-side-text)"],
  ["--ds-side-text-2", "bg-(--ds-side-text-2)"],
  ["--ds-side-text-3", "bg-(--ds-side-text-3)"],
  ["--ds-side-done", "bg-(--ds-side-done)"],
  ["--ds-side-ring", "bg-(--ds-side-ring)"],
  ["--ds-cue", "bg-(--ds-cue)"],
  ["--ds-well", "bg-(--ds-well)"],
  ["--ds-well-hover", "bg-(--ds-well-hover)"],
  ["--ds-chrome", "bg-(--ds-chrome)"],
  ["--ds-chrome-text", "bg-(--ds-chrome-text)"],
  ["--ds-chrome-text-2", "bg-(--ds-chrome-text-2)"],
  ["--ds-halo", "bg-(--ds-halo)"],
  ["--ds-on-well", "bg-(--ds-on-well)"],
  ["--ds-well-button", "bg-(--ds-well-button)"],
] as const;

const CLASS_SWATCHES = [
  "bg-(--ds-class-1)", "bg-(--ds-class-2)", "bg-(--ds-class-3)", "bg-(--ds-class-4)", "bg-(--ds-class-5)",
  "bg-(--ds-class-6)", "bg-(--ds-class-7)", "bg-(--ds-class-8)", "bg-(--ds-class-9)", "bg-(--ds-class-10)",
  "bg-(--ds-class-11)", "bg-(--ds-class-12)", "bg-(--ds-class-13)", "bg-(--ds-class-14)", "bg-(--ds-class-15)",
  "bg-(--ds-class-16)", "bg-(--ds-class-17)", "bg-(--ds-class-18)", "bg-(--ds-class-19)", "bg-(--ds-class-20)",
] as const;

const CB_SWATCHES = [
  "bg-(--ds-cb-1)", "bg-(--ds-cb-2)", "bg-(--ds-cb-3)", "bg-(--ds-cb-4)",
  "bg-(--ds-cb-5)", "bg-(--ds-cb-6)", "bg-(--ds-cb-7)", "bg-(--ds-cb-8)",
] as const;

// Placeholder finds for the result list: made-up classes and scores, not model output (Art. I).
const SAMPLE_FINDS: Find[] = [
  { id: "a", kind: "mask", className: "example class a", score: 0.9, polygon: [], bbox: [0, 0, 1, 1], areaPct: 1.2, unsure: false, label: "Example class a 1" },
  { id: "b", kind: "box", className: "example class b", score: 0.7, polygon: null, bbox: [0, 0, 1, 1], areaPct: null, unsure: false, label: "Example class b 1" },
  { id: "c", kind: "mask", className: "example class a", score: 0.4, polygon: [], bbox: [0, 0, 1, 1], areaPct: 0.5, unsure: true, label: "Example class a 2" },
];
const SAMPLE_RANKS = { "example class a": 0, "example class b": 1 };

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-t border-border py-8">
      <h2 className="text-h3 text-foreground">{title}</h2>
      {children}
    </section>
  );
}

const Row = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center gap-3">{children}</div>;

/** Flat neutral placeholder content for the image wells (no image, no UI colour). */
const Plate = ({ label }: { label: string }) => (
  <div className="flex size-full items-center justify-center bg-well-hover text-caption text-chrome-muted">{label}</div>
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
        <p className="text-small text-text-2">Overlay palette (DS 8), then the colour-blind preset.</p>
        <ul className="flex flex-wrap gap-2" aria-label="Class colours">
          {CLASS_SWATCHES.map((cls, i) => (
            <li key={cls} data-class-swatch={i + 1} className={`size-6 rounded-tag ${cls}`} />
          ))}
        </ul>
        <ul className="flex flex-wrap gap-2" aria-label="Colour-blind class colours">
          {CB_SWATCHES.map((cls, i) => (
            <li key={cls} data-cb-swatch={i + 1} className={`size-6 rounded-tag border border-border ${cls}`} />
          ))}
        </ul>
        <Row>
          <span data-radius="tag" className="rounded-tag bg-secondary px-2 py-1 text-caption">radius tag 7</span>
          <span data-radius="item" className="rounded-item bg-secondary px-2 py-1 text-caption">radius item 9</span>
          <span data-radius="control" className="rounded-control bg-secondary px-2 py-1 text-caption">radius control 12</span>
          <span data-radius="menu" className="rounded-menu bg-secondary px-2 py-1 text-caption">radius menu 14</span>
          <span data-radius="well" className="rounded-well bg-secondary px-2 py-1 text-caption">radius well 18</span>
        </Row>
        <Row>
          <span data-shadow="pop" className="rounded-menu bg-popover px-3 py-2 text-caption shadow-pop">pop shadow</span>
          <span data-shadow="raise" className="rounded-item bg-card px-3 py-2 text-caption shadow-raise">raise</span>
          <span data-shadow="well" className="rounded-control bg-card px-3 py-2 text-caption shadow-well">well shadow</span>
        </Row>
      </Section>

      <Section title="Buttons">
        <Row>
          <Button data-demo="btn-primary">Primary</Button>
          <Button disabled data-demo="btn-disabled">Disabled</Button>
          <Button variant="text" data-demo="btn-text">Text</Button>
          <Button variant="text" size="sm" data-demo="btn-sm">Small text</Button>
          <Button variant="text" arrow data-demo="btn-arrow">Text with arrow</Button>
        </Row>
        <div className="flex items-center justify-center rounded-control bg-well p-6">
          <Button variant="well" data-demo="btn-well">Choose a photo</Button>
        </div>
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
            <ImageWell description="Example neutral well with a placeholder plate" radius="compact">
              <Plate label="Image" />
            </ImageWell>
          </div>
          <ImageWell description="Example well while a run is in progress" radius="compact" running overlay={<Plate label="Overlay dimmed" />}>
            <Plate label="Image" />
          </ImageWell>
        </div>
        <div data-demo="image-well-elevated" className="max-w-120">
          <ImageWell description="Example predict-page well with its shadow" elevated>
            <Plate label="Predict page well" />
          </ImageWell>
        </div>
        <div data-demo="swipe-compare">
          <SwipeCompare before={<Plate label="Before" />} after={<Plate label="After" />} label="Compare example image and output" />
        </div>
      </Section>

      <Section title="Predict (010)">
        <div data-demo="predict-steps" className="side rounded-well p-6">
          <StepList current={2} />
        </div>
        <div className="flex max-w-120 flex-col gap-4">
          <div className="flex justify-end rounded-control bg-well p-4">
            <span data-demo="predict-toggles">
              <LayerToggles shown={{ masks: true, boxes: false }} can={{ masks: true, boxes: true }} onToggle={() => {}} />
            </span>
          </div>
          <span data-demo="predict-picker">
            <ModelPicker slot="Model" name="Example model" score="score" open={false} menuId="demo-menu" onToggle={() => {}} />
          </span>
          <span data-demo="predict-button">
            <PredictButton label="Predict" running={false} disabled={false} hint="Hint text under the button." onPress={() => {}} />
          </span>
          <span data-demo="predict-button-running">
            <PredictButton label="Predicting…" running disabled hint="" onPress={() => {}} />
          </span>
          <span data-demo="predict-problem">
            <ProblemMessage message="A problem message in plain words." />
          </span>
          <span data-demo="predict-skeleton">
            <ResultSkeleton breathing={false} />
          </span>
          <span data-demo="predict-list">
            <ResultList finds={SAMPLE_FINDS} ranks={SAMPLE_RANKS} active={null} pin={null} onHover={() => {}} onPin={() => {}} />
          </span>
        </div>
      </Section>

      <Section title="Navy sidebar (.side) sample">
        <div data-demo="side" className="side flex flex-col gap-4 rounded-well p-6">
          <p className="text-title text-side-heading">SeaBed-Net</p>
          <p className="text-lead text-text-2">The same tokens with the navy values: the sidebar and the dark reading theme.</p>
          <Row>
            <Button>Primary</Button>
            <Button variant="text">Text</Button>
            <Badge status="ready">Ready</Badge>
            <Badge status="processing">Processing</Badge>
          </Row>
          <p className="text-caption text-muted-foreground">Lightest text on navy (--side-text-3).</p>
        </div>
      </Section>
    </>
  );
}
