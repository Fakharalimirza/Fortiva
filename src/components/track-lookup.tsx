"use client";

import { useSearchParams } from 'next/navigation';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { motion } from 'framer-motion';
import { Search, Loader2, CheckCircle2, Circle, FileSearch } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { lookupTracking } from '@/app/[locale]/track/actions';

const STAGES = [
  'Received',
  'In Preparation',
  'Submitted to Authority',
  'Attestation in Progress',
  'Ready for Collection',
  'Delivered',
] as const;

const STAGE_KEYS = ['received', 'in_preparation', 'submitted', 'attestation', 'ready', 'delivered'] as const;

type TrackingResult = {
  name: string;
  subject: string;
  stage: string;
  status: string;
  modified: string;
};

export default function TrackLookup() {
  const searchParams = useSearchParams();
  const t = useTranslations('TrackPage');
  const [ref, setRef] = React.useState(searchParams.get('ref') || '');
  const [state, setState] = React.useState<'idle' | 'loading' | 'found' | 'missing'>('idle');
  const [result, setResult] = React.useState<TrackingResult | null>(null);

  async function doLookup(value: string) {
    const v = value.trim();
    if (!v) return;
    setState('loading');
    setResult(null);
    try {
      const res = await lookupTracking(v);
      if (res.success) {
        setResult(res.info);
        setState('found');
      } else {
        setState('missing');
      }
    } catch {
      setState('missing');
    }
  }

  React.useEffect(() => {
    const preset = searchParams.get('ref');
    if (preset) doLookup(preset);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentIndex = result ? Math.max(0, STAGES.indexOf(result.stage as (typeof STAGES)[number])) : -1;

  return (
    <div className="space-y-6">
      <form
        onSubmit={(e) => { e.preventDefault(); doLookup(ref); }}
        className="flex flex-col sm:flex-row gap-3"
      >
        <Input
          value={ref}
          onChange={(e) => setRef(e.target.value.toUpperCase())}
          placeholder={t('placeholder')}
          dir="ltr"
          className="min-h-[52px] text-center sm:text-start font-mono tracking-wide"
        />
        <Button type="submit" size="lg" className="rounded-full min-h-[52px] px-8" disabled={state === 'loading'}>
          {state === 'loading' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4 me-2" />}
          {state === 'loading' ? t('searching') : t('button')}
        </Button>
      </form>

      {state === 'missing' && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center text-center py-8 space-y-3">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <FileSearch className="h-7 w-7" />
          </span>
          <h3 className="text-lg font-bold font-headline">{t('notFoundTitle')}</h3>
          <p className="text-muted-foreground max-w-sm">{t('notFoundDesc')}</p>
        </motion.div>
      )}

      {state === 'found' && result && (
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
          <Card className="bg-white dark:bg-card border-border shadow-md overflow-hidden">
            <CardContent className="p-6 md:p-8">
              <div className="text-center mb-6">
                <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">{result.name}</p>
                <h3 className="text-xl font-bold font-headline mt-1">{result.subject}</h3>
                <p className="text-sm text-muted-foreground mt-1">
                  {t('updatedOn')}: {new Date(result.modified).toLocaleDateString()}
                </p>
              </div>
              <ol className="space-y-0">
                {STAGES.map((stage, i) => {
                  const done = i < currentIndex;
                  const current = i === currentIndex;
                  return (
                    <li key={stage} className="flex gap-4">
                      <div className="flex flex-col items-center">
                        <span className={`flex h-8 w-8 items-center justify-center rounded-full border-2 shrink-0 ${
                          done
                            ? 'bg-primary border-primary text-primary-foreground'
                            : current
                              ? 'border-primary text-primary bg-primary/10 shadow-[0_0_14px_hsl(var(--primary)/0.4)]'
                              : 'border-border text-muted-foreground'
                        }`}>
                          {done ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-3 w-3" />}
                        </span>
                        {i < STAGES.length - 1 && (
                          <span className={`w-0.5 flex-1 min-h-[20px] ${i < currentIndex ? 'bg-primary' : 'bg-border'}`} />
                        )}
                      </div>
                      <div className="pb-6">
                        <p className={`font-semibold ${current ? 'text-emerald-900 dark:text-primary' : done ? '' : 'text-muted-foreground'}`}>
                          {t(`stages.${STAGE_KEYS[i]}`)}
                        </p>
                        {current && (
                          <p className="text-xs text-muted-foreground mt-0.5">{t('currentStage')}</p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </CardContent>
          </Card>
        </motion.div>
      )}
    </div>
  );
}
