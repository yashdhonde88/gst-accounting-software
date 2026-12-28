import * as React from 'react'
import {
  CalculatorIcon,
  CheckCircle2Icon,
  DropletsIcon,
  FlaskConicalIcon,
  PackageIcon,
} from 'lucide-react'

import { Badge } from '#/components/ui/badge.tsx'
import { Button } from '#/components/ui/button.tsx'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card.tsx'
import { Input } from '#/components/ui/input.tsx'
import { Label } from '#/components/ui/label.tsx'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table.tsx'
import { WorkspacePage } from '#/features/app-shell/components/workspace-page.tsx'

type FormulaMaterial = {
  item: string
  qtyPerBase: number
  unit: string
  note: string
}

type DairyFormula = {
  id: string
  name: string
  category: string
  milkStandard: string
  baseOutputQty: number
  outputUnit: string
  yieldSummary: string
  byProducts: string
  processNotes: string
  rawMaterials: Array<FormulaMaterial>
  packagingMaterials: Array<FormulaMaterial>
}

const DAIRY_FORMULAS: Array<DairyFormula> = [
  {
    id: 'desi-ghee-buffalo',
    name: 'Desi Ghee (Buffalo / Full Cream)',
    category: 'Fat / Clarified Butter',
    milkStandard: '6.0% Fat · 9.0% SNF',
    baseOutputQty: 1,
    outputUnit: 'Kg',
    yieldSummary: '18 L Full Cream Milk -> ~1.25 Kg White Butter -> 1 Kg Ghee',
    byProducts: '~15.5 L Skim Milk + ~0.8 L Buttermilk (Chaas)',
    processNotes:
      'Cream separation (~40% fat) -> churning into makkhan -> slow clarification at 110–115 °C until moisture <0.5%.',
    rawMaterials: [
      {
        item: 'Full Cream / Buffalo Milk (6% Fat)',
        qtyPerBase: 18,
        unit: 'Litre',
        note: 'Primary milk input (~93% fat recovery)',
      },
      {
        item: 'Curd Starter / Jamun (if Bilona method)',
        qtyPerBase: 0.35,
        unit: 'Kg',
        note: '~2% of milk weight for culturing',
      },
    ],
    packagingMaterials: [
      {
        item: '1 Kg Food-Grade Jar / Tin',
        qtyPerBase: 1,
        unit: 'Pc',
        note: 'PET jar or lacquered tin',
      },
      {
        item: 'Induction Seal / Tamper Lid',
        qtyPerBase: 1,
        unit: 'Pc',
        note: 'Airtight sealing',
      },
      {
        item: 'Product Label',
        qtyPerBase: 1,
        unit: 'Pc',
        note: 'Batch, MFG, EXP & FSSAI label',
      },
    ],
  },
  {
    id: 'cow-ghee',
    name: 'Pure Cow Ghee',
    category: 'Fat / Clarified Butter',
    milkStandard: '4.0% Fat · 8.5% SNF',
    baseOutputQty: 1,
    outputUnit: 'Kg',
    yieldSummary: '26 L Cow Milk -> ~1.25 Kg Cow Butter -> 1 Kg Cow Ghee',
    byProducts: '~22.5 L Skim Milk + ~1.1 L Cow Buttermilk',
    processNotes:
      'Lower fat % in cow milk (~4%) requires 25–27 L milk per Kg ghee; clarify gently at 108–112 °C to keep golden aroma.',
    rawMaterials: [
      {
        item: 'Fresh Cow Milk (4% Fat)',
        qtyPerBase: 26,
        unit: 'Litre',
        note: 'Primary milk input',
      },
      {
        item: 'Curd Starter / Culture (if Bilona method)',
        qtyPerBase: 0.5,
        unit: 'Kg',
        note: '~2% starter culture',
      },
    ],
    packagingMaterials: [
      {
        item: '1 Kg Glass / PET Jar',
        qtyPerBase: 1,
        unit: 'Pc',
        note: 'Moisture-barrier pack',
      },
      {
        item: 'Tamper-Evident Cap & Seal',
        qtyPerBase: 1,
        unit: 'Pc',
        note: 'Leak-proof seal',
      },
      {
        item: 'Product Label',
        qtyPerBase: 1,
        unit: 'Pc',
        note: 'Batch & nutrition label',
      },
    ],
  },
  {
    id: 'paneer',
    name: 'Fresh Malai Paneer',
    category: 'Coagulated Milk Solid',
    milkStandard: '6.0% Fat · 9.0% SNF',
    baseOutputQty: 1,
    outputUnit: 'Kg',
    yieldSummary: '5.5 L Full Cream Milk -> 1 Kg Soft Paneer (~18–20% yield)',
    byProducts: '~4.2 L Paneer Whey',
    processNotes:
      'Boil milk to 90 °C, cool to 72–75 °C, add 1–2% citric acid solution gradually, press 20–30 min, chill in 4 °C water.',
    rawMaterials: [
      {
        item: 'Full Cream / Buffalo Milk (6% Fat)',
        qtyPerBase: 5.5,
        unit: 'Litre',
        note: 'Standard dairy yield (~180–190 g/L)',
      },
      {
        item: 'Food-Grade Citric Acid',
        qtyPerBase: 0.012,
        unit: 'Kg',
        note: '12 g dissolved in warm water (or 150 ml sour whey)',
      },
      {
        item: 'Chilled Potable Water',
        qtyPerBase: 1,
        unit: 'Litre',
        note: 'For coagulant dilution & chilling',
      },
    ],
    packagingMaterials: [
      {
        item: '1 Kg Vacuum / Food-Grade Pouch',
        qtyPerBase: 1,
        unit: 'Pc',
        note: 'High-barrier chilled pouch',
      },
      {
        item: 'Product Label',
        qtyPerBase: 1,
        unit: 'Pc',
        note: 'Keep refrigerated 0–4 °C mark',
      },
    ],
  },
  {
    id: 'dahi',
    name: 'Set Dahi (Curd)',
    category: 'Fermented Dairy',
    milkStandard: '4.5% Fat · 9.0% SNF',
    baseOutputQty: 10,
    outputUnit: 'Kg',
    yieldSummary: '10.2 L Standardized Milk + 200 g Culture -> 10 Kg Set Dahi',
    byProducts: 'Nil (~2% handling & evaporation loss)',
    processNotes:
      'Pasteurize milk at 85 °C for 15 min, cool to 42 °C, mix 2% dahi culture, fill in cups and incubate 5–6 hrs at 42 °C.',
    rawMaterials: [
      {
        item: 'Standardized Milk (4.5% Fat)',
        qtyPerBase: 10.2,
        unit: 'Litre',
        note: 'Includes ~2% evaporation during heating',
      },
      {
        item: 'Skim Milk Powder (SMP)',
        qtyPerBase: 0.2,
        unit: 'Kg',
        note: 'Optional 2% SNF boost for firm body',
      },
      {
        item: 'Dahi Starter Culture (Jamun)',
        qtyPerBase: 0.2,
        unit: 'Kg',
        note: '2% inoculation rate at 42 °C',
      },
    ],
    packagingMaterials: [
      {
        item: '500 g Food-Grade Curd Cups',
        qtyPerBase: 20,
        unit: 'Pc',
        note: '20 cups per 10 Kg batch',
      },
      {
        item: 'Heat-Seal Foil Lids',
        qtyPerBase: 20,
        unit: 'Pc',
        note: '1 lid per cup',
      },
      {
        item: 'Outer Crate / Carton',
        qtyPerBase: 1,
        unit: 'Pc',
        note: 'Holds 10 Kg cups',
      },
    ],
  },
  {
    id: 'white-butter',
    name: 'Unsalted White Butter (Makkhan)',
    category: 'Milk Fat',
    milkStandard: '6.0% Fat · 80–82% Butter Fat',
    baseOutputQty: 1,
    outputUnit: 'Kg',
    yieldSummary: '14.5 L Milk (or 2.1 Kg 40% Cream) -> 1 Kg White Butter',
    byProducts: '~12.5 L Skim Milk + ~1.1 L Buttermilk',
    processNotes:
      'Separate cream at 40% fat, age at 8–10 °C for 12 hrs, churn at 10–12 °C until butter grains form, wash with chilled water.',
    rawMaterials: [
      {
        item: 'Fresh Milk (6% Fat) OR',
        qtyPerBase: 14.5,
        unit: 'Litre',
        note: 'Alternative: 2.1 Kg of 40% Dairy Cream',
      },
      {
        item: 'Chilled Potable Water',
        qtyPerBase: 0.5,
        unit: 'Litre',
        note: 'For washing butter grains',
      },
    ],
    packagingMaterials: [
      {
        item: '500 g Parchment Butter Wrap',
        qtyPerBase: 2,
        unit: 'Pc',
        note: 'Greaseproof inner wrap',
      },
      {
        item: '500 g Printed Mono Carton',
        qtyPerBase: 2,
        unit: 'Pc',
        note: 'Outer retail box',
      },
    ],
  },
  {
    id: 'khoa-mawa',
    name: 'Fresh Khoa / Mawa',
    category: 'Heat-Desiccated Milk Solid',
    milkStandard: '6.0% Fat · 9.0% SNF',
    baseOutputQty: 1,
    outputUnit: 'Kg',
    yieldSummary: '4.5 L Buffalo Milk -> 1 Kg Khoa (~22–24% yield)',
    byProducts: 'Steam / water vapour only',
    processNotes:
      'Rapid boiling with continuous scraping in steam kettle or kadhai until pat/dough forms (~25–30% moisture left).',
    rawMaterials: [
      {
        item: 'Buffalo / Full Cream Milk (6% Fat)',
        qtyPerBase: 4.5,
        unit: 'Litre',
        note: 'Cow milk needs ~5.5 L per Kg khoa',
      },
    ],
    packagingMaterials: [
      {
        item: '1 Kg Food-Grade Pouch / Tray',
        qtyPerBase: 1,
        unit: 'Pc',
        note: 'Cool completely before sealing',
      },
      {
        item: 'Product Label',
        qtyPerBase: 1,
        unit: 'Pc',
        note: 'Shelf life 5–7 days chilled',
      },
    ],
  },
  {
    id: 'masala-chaas',
    name: 'Masala Chaas (Spiced Buttermilk)',
    category: 'Fermented Beverage',
    milkStandard: 'Low-Fat (~1.5–1.8% Fat)',
    baseOutputQty: 10,
    outputUnit: 'Litre',
    yieldSummary: '4 Kg Curd + 6 L Chilled Water + Spices -> 10 L Masala Chaas',
    byProducts: 'Nil',
    processNotes:
      'Blend curd smoothly without lumps, dilute with chilled RO water, mix salt and spice extract, chill below 4 °C.',
    rawMaterials: [
      {
        item: 'Fresh Set Curd / Dahi',
        qtyPerBase: 4,
        unit: 'Kg',
        note: '40% curd base',
      },
      {
        item: 'Chilled RO Potable Water',
        qtyPerBase: 6,
        unit: 'Litre',
        note: '60% dilution at 4–6 °C',
      },
      {
        item: 'Iodized Salt + Black Salt',
        qtyPerBase: 0.08,
        unit: 'Kg',
        note: '80 g (60 g common salt + 20 g black salt)',
      },
      {
        item: 'Roasted Cumin & Mint Spice Mix',
        qtyPerBase: 0.04,
        unit: 'Kg',
        note: '30 g roasted jeera + 10 g dry mint/ginger',
      },
    ],
    packagingMaterials: [
      {
        item: '200 ml Pouches / PET Bottles',
        qtyPerBase: 50,
        unit: 'Pc',
        note: '50 packs per 10 Litre batch',
      },
      {
        item: 'Outer Crate /Shrink Tray',
        qtyPerBase: 2,
        unit: 'Pc',
        note: '25 packs per crate',
      },
    ],
  },
  {
    id: 'sweet-lassi',
    name: 'Sweet Punjabi Lassi',
    category: 'Fermented Beverage',
    milkStandard: '3.0–3.5% Fat · Smooth Blend',
    baseOutputQty: 10,
    outputUnit: 'Litre',
    yieldSummary: '7 Kg Curd + 2 L Water + 1.2 Kg Sugar -> 10 L Sweet Lassi',
    byProducts: 'Nil',
    processNotes:
      'Whisk chilled curd gently (avoid over-shearing), dissolve sugar syrup and cardamom, keep refrigerated at 4 °C.',
    rawMaterials: [
      {
        item: 'Thick Fresh Curd / Dahi',
        qtyPerBase: 7,
        unit: 'Kg',
        note: '70% rich curd base',
      },
      {
        item: 'Chilled RO Water / Milk',
        qtyPerBase: 2,
        unit: 'Litre',
        note: 'Consistency adjustment',
      },
      {
        item: 'Refined Cane Sugar',
        qtyPerBase: 1.2,
        unit: 'Kg',
        note: '12% sweetness level',
      },
      {
        item: 'Green Cardamom (Elaichi) Powder',
        qtyPerBase: 0.005,
        unit: 'Kg',
        note: '5 g aromatic flavouring',
      },
    ],
    packagingMaterials: [
      {
        item: '200 ml Cups / PET Bottles',
        qtyPerBase: 50,
        unit: 'Pc',
        note: '50 servings per 10 Litre',
      },
      {
        item: 'Lids / Caps & Labels',
        qtyPerBase: 50,
        unit: 'Pc',
        note: '1 per pack',
      },
    ],
  },
  {
    id: 'shrikhand',
    name: 'Keshar / Elaichi Shrikhand',
    category: 'Concentrated Cultured Dessert',
    milkStandard: 'Chakka + Sugar Blend',
    baseOutputQty: 1,
    outputUnit: 'Kg',
    yieldSummary: '2.5 L Milk -> 2.5 Kg Curd -> 0.55 Kg Chakka -> 1 Kg Shrikhand',
    byProducts: '~1.9 L Acid Whey (Chakka Drain)',
    processNotes:
      'Hang curd in muslin cloth 8–10 hrs at 4–8 °C to obtain chakka (~550 g), knead smoothly with 450 g powdered sugar and elaichi.',
    rawMaterials: [
      {
        item: 'Buffalo / Full Cream Milk (or 0.55 Kg Chakka)',
        qtyPerBase: 2.5,
        unit: 'Litre',
        note: 'Produces 2.5 Kg curd -> 550 g strained chakka',
      },
      {
        item: 'Dahi Starter Culture',
        qtyPerBase: 0.05,
        unit: 'Kg',
        note: '50 g for setting curd',
      },
      {
        item: 'Fine Powdered Sugar (Bura / Icing)',
        qtyPerBase: 0.45,
        unit: 'Kg',
        note: '45% by weight of final shrikhand',
      },
      {
        item: 'Cardamom & Saffron Mix',
        qtyPerBase: 0.003,
        unit: 'Kg',
        note: '3 g elaichi + saffron strands',
      },
    ],
    packagingMaterials: [
      {
        item: '500 g Food-Grade Tubs with Lids',
        qtyPerBase: 2,
        unit: 'Pc',
        note: '2 tubs per 1 Kg',
      },
      {
        item: 'Product Label',
        qtyPerBase: 2,
        unit: 'Pc',
        note: '1 label per tub',
      },
    ],
  },
]

function formatScaledQty(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0'
  if (value < 0.1) return Number(value.toFixed(3)).toString()
  if (value < 10) return Number(value.toFixed(2)).toString()
  return Number(value.toFixed(1)).toString()
}

export function DairyFormulasPanel() {
  const [selectedId, setSelectedId] = React.useState(DAIRY_FORMULAS[0].id)
  const [targetQtyInput, setTargetQtyInput] = React.useState('10')

  const selectedFormula =
    DAIRY_FORMULAS.find((formula) => formula.id === selectedId) ??
    DAIRY_FORMULAS[0]

  const targetQtyNum = Math.max(0, Number(targetQtyInput || 0))
  const scale =
    selectedFormula.baseOutputQty > 0
      ? targetQtyNum / selectedFormula.baseOutputQty
      : 1

  const presetQuantities = [1, 5, 10, 25, 50, 100]

  return (
    <WorkspacePage
      description="Standard real-world dairy manufacturing formulas to calculate exact raw milk, culture, coagulant, and packaging quantities."
      title="Demo — Dairy Product Formulas"
    >
      <div className="flex flex-wrap gap-2">
        {DAIRY_FORMULAS.map((formula) => {
          const active = formula.id === selectedFormula.id
          return (
            <Button
              key={formula.id}
              onClick={() => setSelectedId(formula.id)}
              size="sm"
              type="button"
              variant={active ? 'default' : 'outline'}
            >
              {formula.name}
            </Button>
          )
        })}
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex flex-col gap-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <FlaskConicalIcon className="size-4 text-muted-foreground" />
                {selectedFormula.name}
              </CardTitle>
              <CardDescription className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{selectedFormula.category}</Badge>
                <Badge variant="secondary">
                  {selectedFormula.milkStandard}
                </Badge>
                <span>{selectedFormula.yieldSummary}</span>
              </CardDescription>
            </div>

            <div className="flex flex-col gap-1.5 sm:w-64">
              <Label htmlFor="demo-target-qty">
                Batch output qty ({selectedFormula.outputUnit})
              </Label>
              <div className="flex items-center gap-2">
                <Input
                  className="tabular-nums"
                  id="demo-target-qty"
                  inputMode="decimal"
                  onChange={(event) => setTargetQtyInput(event.target.value)}
                  value={targetQtyInput}
                />
                <span className="text-xs font-medium text-muted-foreground">
                  {selectedFormula.outputUnit}
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {presetQuantities.map((preset) => (
                  <Button
                    className="h-6 px-2 text-xs"
                    key={preset}
                    onClick={() => setTargetQtyInput(String(preset))}
                    size="sm"
                    type="button"
                    variant={
                      targetQtyNum === preset ? 'secondary' : 'ghost'
                    }
                  >
                    {preset} {selectedFormula.outputUnit}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="grid gap-3 rounded-md border border-border bg-muted/30 p-3 text-xs sm:grid-cols-2">
            <div className="flex items-start gap-2">
              <DropletsIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <div>
                <span className="font-medium text-foreground">
                  By-products & recovery
                </span>
                <p className="text-muted-foreground">
                  {selectedFormula.byProducts}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <div>
                <span className="font-medium text-foreground">
                  Standard process method
                </span>
                <p className="text-muted-foreground">
                  {selectedFormula.processNotes}
                </p>
              </div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2 text-sm font-medium">
                <CalculatorIcon className="size-4 text-muted-foreground" />
                Raw materials needed for {formatScaledQty(targetQtyNum)}{' '}
                {selectedFormula.outputUnit}
              </div>
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item</TableHead>
                      <TableHead className="text-right">
                        Per {selectedFormula.baseOutputQty}{' '}
                        {selectedFormula.outputUnit}
                      </TableHead>
                      <TableHead className="text-right">
                        Required qty
                      </TableHead>
                      <TableHead>Unit</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {selectedFormula.rawMaterials.map((row) => (
                      <TableRow key={row.item}>
                        <TableCell>
                          <div className="font-medium">{row.item}</div>
                          <div className="text-xs text-muted-foreground">
                            {row.note}
                          </div>
                        </TableCell>
                        <TableCell className="text-right text-xs text-muted-foreground tabular-nums">
                          {formatScaledQty(row.qtyPerBase)}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {formatScaledQty(row.qtyPerBase * scale)}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {row.unit}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2 text-sm font-medium">
                <PackageIcon className="size-4 text-muted-foreground" />
                Packaging materials needed for {formatScaledQty(targetQtyNum)}{' '}
                {selectedFormula.outputUnit}
              </div>
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Packaging item</TableHead>
                      <TableHead className="text-right">
                        Per {selectedFormula.baseOutputQty}{' '}
                        {selectedFormula.outputUnit}
                      </TableHead>
                      <TableHead className="text-right">
                        Required qty
                      </TableHead>
                      <TableHead>Unit</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {selectedFormula.packagingMaterials.map((row) => (
                      <TableRow key={row.item}>
                        <TableCell>
                          <div className="font-medium">{row.item}</div>
                          <div className="text-xs text-muted-foreground">
                            {row.note}
                          </div>
                        </TableCell>
                        <TableCell className="text-right text-xs text-muted-foreground tabular-nums">
                          {formatScaledQty(row.qtyPerBase)}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {formatScaledQty(row.qtyPerBase * scale)}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {row.unit}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Quick dairy yield reference chart
          </CardTitle>
          <CardDescription>
            Standard input-to-output conversion benchmarks across common dairy
            products (click any row to load into calculator).
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>Milk standard</TableHead>
                <TableHead>Base batch</TableHead>
                <TableHead>Main raw ingredients</TableHead>
                <TableHead>By-products</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {DAIRY_FORMULAS.map((formula) => (
                <TableRow
                  className="cursor-pointer hover:bg-muted/50"
                  key={formula.id}
                  onClick={() => setSelectedId(formula.id)}
                >
                  <TableCell className="font-medium">{formula.name}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formula.milkStandard}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {formula.baseOutputQty} {formula.outputUnit}
                  </TableCell>
                  <TableCell className="text-xs">
                    {formula.rawMaterials
                      .map(
                        (r) =>
                          `${r.item}: ${formatScaledQty(r.qtyPerBase)} ${r.unit}`,
                      )
                      .join(' · ')}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formula.byProducts}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </WorkspacePage>
  )
}
