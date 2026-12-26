/**
 * Manual historical snapshot creation with asset allocation breakdown
 *
 * Three Tabs:
 * 1. General: Year, month, total net worth, liquid/illiquid split
 * 2. Asset Classes: one euro field per member of the AssetClass union, generated from
 *    ASSET_CLASS_SEQUENCE. NEVER hand-list the classes here: the sum of the fields is
 *    cross-validated against the total, so a class the form does not offer makes an honest
 *    snapshot impossible to enter, not merely incomplete — which is what six hard-coded
 *    fields did to Trend Following and Carry until 2026-08-30.
 * 3. Individual Assets: Optional granular detail per asset
 *
 * Validation: Three-stage pipeline ensures data integrity
 * - Stage 1: Parse inputs to numbers
 * - Stage 2: Validate individual fields
 * - Stage 3: Cross-validate sums (±0.01 floating-point tolerance)
 */
'use client';

import { useState, type RefObject } from 'react';
import { ResponsiveModal } from '@/components/ui/responsive-modal';
import { describeWriteError, type ModalStatus } from '@/lib/utils/dialogNarrative';
import { cachedFormatCurrencyEUR } from '@/lib/utils/formatters';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { authenticatedFetch } from '@/lib/utils/authFetch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ASSET_CLASS_LABELS, ASSET_CLASS_SEQUENCE } from '@/lib/utils/allocationUtils';
import { emptyClassAmounts, parseAmount, sumClassAmounts } from '@/lib/utils/manualSnapshotAmounts';
import { Plus, Trash2 } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MONTH_NAMES } from '@/lib/constants/months';

interface CreateManualSnapshotModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  onSuccess?: () => void;
  /** Where the focus goes on close: the control that asked, even if the code landed later. */
  returnFocusTo?: RefObject<HTMLElement | null>;
}

interface AssetEntry {
  assetId: string;
  ticker: string;
  name: string;
  quantity: number;
  price: number;
  totalValue: number;
}

/**
 * Throws the server's message when the snapshot was refused. Module-level so the component holds
 * no `throw` inside its try: the React Compiler cannot lower one there.
 */
async function assertSnapshotCreated(response: Response): Promise<void> {
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Errore durante la creazione dello snapshot');
  }
}

export function CreateManualSnapshotModal({
  open,
  onOpenChange,
  userId,
  onSuccess,
  returnFocusTo,
}: CreateManualSnapshotModalProps) {
  const currentDate = new Date();
  const [year, setYear] = useState<string>(currentDate.getFullYear().toString());
  const [month, setMonth] = useState<string>((currentDate.getMonth() + 1).toString());
  const [totalNetWorth, setTotalNetWorth] = useState<string>('');
  const [liquidNetWorth, setLiquidNetWorth] = useState<string>('');
  const [illiquidNetWorth, setIlliquidNetWorth] = useState<string>('');

  // Asset class values
  const [byClass, setByClass] = useState<Record<string, string>>(emptyClassAmounts);

  // Asset entries
  const [assets, setAssets] = useState<AssetEntry[]>([]);

  const [isCreating, setIsCreating] = useState(false);
  const [status, setStatus] = useState<ModalStatus>({ phase: 'idle' });

  const addAsset = () => {
    setAssets([
      ...assets,
      {
        assetId: `manual-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        ticker: '',
        name: '',
        quantity: 0,
        price: 0,
        totalValue: 0,
      },
    ]);
  };

  const removeAsset = (index: number) => {
    setAssets(assets.filter((_, i) => i !== index));
  };

  const updateAsset = (index: number, field: keyof AssetEntry, value: string | number) => {
    const updatedAssets = [...assets];
    updatedAssets[index] = {
      ...updatedAssets[index],
      [field]: value,
    };

    // Recalculate totalValue if quantity or price changes
    if (field === 'quantity' || field === 'price') {
      const qty = field === 'quantity' ? Number(value) : updatedAssets[index].quantity;
      const prc = field === 'price' ? Number(value) : updatedAssets[index].price;
      updatedAssets[index].totalValue = qty * prc;
    }

    setAssets(updatedAssets);
  };

  const calculateAssetAllocation = (total: number, byAssetClass: Record<string, number>) => {
    const allocation: Record<string, number> = {};
    if (total > 0) {
      Object.entries(byAssetClass).forEach(([assetClass, value]) => {
        allocation[assetClass] = (value / total) * 100;
      });
    }
    return allocation;
  };

  const handleCreate = async () => {
    // Validate inputs
    const yearNum = parseInt(year);
    const monthNum = parseInt(month);
    const totalNW = parseFloat(totalNetWorth);
    const liquidNW = parseFloat(liquidNetWorth);
    const illiquidNW = parseFloat(illiquidNetWorth);

    if (isNaN(yearNum) || yearNum < 1900 || yearNum > 2100) {
      setStatus({ phase: 'error', message: 'L’anno non è valido.' });
      return;
    }

    if (isNaN(monthNum) || monthNum < 1 || monthNum > 12) {
      setStatus({ phase: 'error', message: 'Il mese deve essere un numero da 1 a 12.' });
      return;
    }

    if (isNaN(totalNW) || totalNW < 0) {
      setStatus({ phase: 'error', message: 'Il patrimonio totale non è un numero valido.' });
      return;
    }

    if (isNaN(liquidNW) || liquidNW < 0) {
      setStatus({ phase: 'error', message: 'Il patrimonio liquido non è un numero valido.' });
      return;
    }

    if (isNaN(illiquidNW) || illiquidNW < 0) {
      setStatus({ phase: 'error', message: 'Il patrimonio illiquido non è un numero valido.' });
      return;
    }

    // Build byAssetClass object
    const byAssetClass: Record<string, number> = {};
    // A class left at 0 is absent from the document, not stored as a zero: `byAssetClass` is
    // read with `?? 0` everywhere, and an explicit zero would claim the user measured it.
    for (const assetClass of ASSET_CLASS_SEQUENCE) {
      const value = parseAmount(byClass[assetClass]);
      if (value > 0) byAssetClass[assetClass] = value;
    }

    // Validate asset class sum
    const assetClassSum = sumClassAmounts(byClass);
    if (Math.abs(assetClassSum - totalNW) > 0.01) {
      setStatus({ phase: 'error', message:
        `Le classi sommano a ${cachedFormatCurrencyEUR(assetClassSum)}, il patrimonio totale è ${cachedFormatCurrencyEUR(totalNW)}: i due devono coincidere.`
      });
      return;
    }

    // Validate liquidity sum
    if (Math.abs(liquidNW + illiquidNW - totalNW) > 0.01) {
      setStatus({ phase: 'error', message:
        `Liquido e illiquido sommano a ${cachedFormatCurrencyEUR(liquidNW + illiquidNW)}, il patrimonio totale è ${cachedFormatCurrencyEUR(totalNW)}: i due devono coincidere.`
      });
      return;
    }

    // Calculate asset allocation
    const assetAllocation = calculateAssetAllocation(totalNW, byAssetClass);

    setIsCreating(true);

    try {
      // Create snapshot document
      const snapshot = {
        userId,
        year: yearNum,
        month: monthNum,
        totalNetWorth: totalNW,
        liquidNetWorth: liquidNW,
        illiquidNetWorth: illiquidNW,
        byAssetClass,
        byAsset: assets,
        assetAllocation,
        createdAt: new Date(),
      };

      // Save to Firestore
      const response = await authenticatedFetch('/api/portfolio/snapshot/manual', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(snapshot),
      });

      await assertSnapshotCreated(response);

      toast.success('Snapshot creato');
      onOpenChange(false);
      if (onSuccess) onSuccess();

      // Reset form
      resetForm();
    } catch (error) {
      console.error('Error creating manual snapshot:', error);
      setStatus({ phase: 'error', message: describeWriteError(error) });
    }
    // After the try/catch, not in a `finally`: the React Compiler cannot lower try/finally.
    setIsCreating(false);
  };

  const resetForm = () => {
    const currentDate = new Date();
    setYear(currentDate.getFullYear().toString());
    setMonth((currentDate.getMonth() + 1).toString());
    setTotalNetWorth('');
    setLiquidNetWorth('');
    setIlliquidNetWorth('');
    setByClass(emptyClassAmounts());
    setAssets([]);
  };

  return (
    <ResponsiveModal
      open={open}
      onClose={() => onOpenChange(false)}
      eyebrow="Storico · Snapshot mensile"
      title="Crea uno snapshot a mano"
      returnFocusTo={returnFocusTo}
      reading={
        status.phase === 'error'
          ? { narrative: [{ text: status.message ?? '' }], tone: 'negative' }
          : 'Uno snapshot manuale entra nello Storico come tutti gli altri: le classi devono sommare al patrimonio totale, o il mese risulterebbe incoerente ovunque.'
      }
      width="lg"
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isCreating}>
            Annulla
          </Button>
          <Button onClick={handleCreate} disabled={isCreating}>
            {isCreating ? 'Creazione...' : 'Crea snapshot'}
          </Button>
        </>
      }
    >
        <Tabs defaultValue="general" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="general" className="text-xs sm:text-sm">Dati generali</TabsTrigger>
            <TabsTrigger value="assetclass" className="text-xs sm:text-sm">Asset class</TabsTrigger>
            <TabsTrigger value="assets" className="text-xs sm:text-sm">Strumenti (opzionale)</TabsTrigger>
          </TabsList>

          <TabsContent value="general" className="space-y-4 py-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="year">Anno *</Label>
                <Input
                  id="year"
                  type="number"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder="2024"
                  min="1900"
                  max="2100"
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="month">Mese *</Label>
                {/* Twelve names, not a number from 1 to 12: a constraint the control enforces needs no validation message. */}
                <Select value={month} onValueChange={setMonth}>
                  <SelectTrigger id="month" className="w-full">
                    <SelectValue placeholder="Scegli il mese" />
                  </SelectTrigger>
                  <SelectContent>
                    {MONTH_NAMES.map((name, index) => (
                      <SelectItem key={name} value={String(index + 1)}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="total-net-worth">Patrimonio totale (€) *</Label>
              <Input
                id="total-net-worth"
                type="number"
                value={totalNetWorth}
                onChange={(e) => setTotalNetWorth(e.target.value)}
                placeholder="100000"
                step="0.01"
                min="0"
              />
              <p className="text-xs text-muted-foreground">
                Valore totale del patrimonio netto
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="liquid-net-worth">Patrimonio liquido (€) *</Label>
                <Input
                  id="liquid-net-worth"
                  type="number"
                  value={liquidNetWorth}
                  onChange={(e) => setLiquidNetWorth(e.target.value)}
                  placeholder="85000"
                  step="0.01"
                  min="0"
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="illiquid-net-worth">Patrimonio illiquido (€) *</Label>
                <Input
                  id="illiquid-net-worth"
                  type="number"
                  value={illiquidNetWorth}
                  onChange={(e) => setIlliquidNetWorth(e.target.value)}
                  placeholder="15000"
                  step="0.01"
                  min="0"
                />
              </div>
            </div>

            <div className="rounded-lg bg-muted p-3 border border-border">
              <p className="text-xs text-foreground">
                <strong>Nota:</strong> La somma di Liquido e Illiquido deve essere uguale al Patrimonio Totale.
              </p>
            </div>
          </TabsContent>

          <TabsContent value="assetclass" className="space-y-4 py-4">
            <div className="grid gap-4">
              {ASSET_CLASS_SEQUENCE.map((assetClass) => (
                <div key={assetClass} className="grid gap-2">
                  <Label htmlFor={assetClass}>{ASSET_CLASS_LABELS[assetClass] ?? assetClass} (€)</Label>
                  <Input
                    id={assetClass}
                    type="number"
                    value={byClass[assetClass] ?? '0'}
                    onChange={(e) =>
                      setByClass((previous) => ({ ...previous, [assetClass]: e.target.value }))
                    }
                    placeholder="0"
                    step="0.01"
                    min="0"
                  />
                </div>
              ))}
            </div>

            <div className="rounded-lg bg-warning p-3 border border-warning-border">
              <p className="text-xs text-warning-foreground">
                <strong>Attenzione:</strong> La somma di tutte le Asset Class deve essere uguale al Patrimonio Totale.
                Somma attuale:{' '}
                {cachedFormatCurrencyEUR(sumClassAmounts(byClass))}
              </p>
            </div>
          </TabsContent>

          <TabsContent value="assets" className="space-y-4 py-4">
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                Aggiungi i dettagli degli asset (opzionale)
              </p>
              <Button type="button" variant="outline" size="sm" onClick={addAsset}>
                <Plus className="mr-2 h-4 w-4" />
                Aggiungi Asset
              </Button>
            </div>

            {assets.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground text-sm">
                Nessun asset aggiunto. Questo campo è opzionale.
              </div>
            ) : (
              <div className="space-y-4">
                {assets.map((asset, index) => (
                  <div
                    key={asset.assetId}
                    className="grid gap-3 p-4 border rounded-lg relative"
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="absolute top-2 right-2"
                      onClick={() => removeAsset(index)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="grid gap-2">
                        <Label htmlFor={`ticker-${index}`}>Ticker</Label>
                        <Input
                          id={`ticker-${index}`}
                          value={asset.ticker}
                          onChange={(e) => updateAsset(index, 'ticker', e.target.value)}
                          placeholder="AAPL"
                        />
                      </div>

                      <div className="grid gap-2">
                        <Label htmlFor={`name-${index}`}>Nome</Label>
                        <Input
                          id={`name-${index}`}
                          value={asset.name}
                          onChange={(e) => updateAsset(index, 'name', e.target.value)}
                          placeholder="Apple Inc."
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="grid gap-2">
                        <Label htmlFor={`quantity-${index}`}>Quantità</Label>
                        <Input
                          id={`quantity-${index}`}
                          type="number"
                          value={asset.quantity}
                          onChange={(e) =>
                            updateAsset(index, 'quantity', parseFloat(e.target.value) || 0)
                          }
                          placeholder="0"
                          step="0.01"
                          min="0"
                        />
                      </div>

                      <div className="grid gap-2">
                        <Label htmlFor={`price-${index}`}>Prezzo (€)</Label>
                        <Input
                          id={`price-${index}`}
                          type="number"
                          value={asset.price}
                          onChange={(e) =>
                            updateAsset(index, 'price', parseFloat(e.target.value) || 0)
                          }
                          placeholder="0"
                          step="0.01"
                          min="0"
                        />
                      </div>

                      <div className="grid gap-2">
                        <Label htmlFor={`total-${index}`}>Valore totale</Label>
                        <Input
                          id={`total-${index}`}
                          type="number"
                          value={asset.totalValue.toFixed(2)}
                          readOnly
                          disabled
                          className="bg-muted"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
    </ResponsiveModal>
  );
}
