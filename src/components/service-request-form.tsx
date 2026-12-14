"use client";

import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Loader2, CheckCircle2, Copy, Check } from 'lucide-react';
import * as React from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { services } from '@/lib/data';
import { submitServiceRequest } from '@/app/[locale]/booking/request-actions';

// Fortiva service-request flow. The legacy home-visit booking form
// (booking-form.tsx) is preserved untouched for the cleaning business.
type ValidationMessages = Record<'name' | 'phone' | 'email' | 'service' | 'message' | 'consent', string>;

// Built per render so every error is shown in the visitor's language
// (zod's built-in messages are English-only).
function buildRequestSchema(m: ValidationMessages) {
  return z.object({
    name: z.string().trim().min(2, m.name),
    phone: z.string().trim().min(9, m.phone),
    // Optional: empty string allowed, otherwise must be a valid address.
    email: z.union([z.literal(''), z.string().trim().email(m.email)]),
    service: z.string().min(1, m.service),
    subService: z.string().optional().default(''),
    contactMethod: z.enum(['call', 'whatsapp', 'email']),
    message: z.string().trim().min(10, m.message),
    consent: z.boolean().refine((v) => v === true, m.consent),
  });
}

type RequestFormValues = z.infer<ReturnType<typeof buildRequestSchema>>;

export default function ServiceRequestForm() {
  const searchParams = useSearchParams();
  const paramService = searchParams.get('service') || '';
  const paramItem = searchParams.get('item') || '';
  const defaultService = services.some((s) => s.slug === paramService) ? paramService : '';
  const defaultSub =
    defaultService &&
    services.find((s) => s.slug === defaultService)?.subServiceKeys.includes(paramItem as never)
      ? paramItem
      : '';
  const { toast } = useToast();
  const tServices = useTranslations('Services');
  const t = useTranslations('BookingPage.form');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [reference, setReference] = React.useState<string | null | undefined>(undefined);
  const [copied, setCopied] = React.useState(false);

  const requestSchema = React.useMemo(
    () =>
      buildRequestSchema({
        name: t('validation.name'),
        phone: t('validation.phone'),
        email: t('validation.email'),
        service: t('validation.service'),
        message: t('validation.message'),
        consent: t('validation.consent'),
      }),
    [t],
  );

  const form = useForm<RequestFormValues>({
    resolver: zodResolver(requestSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      service: defaultService,
      subService: defaultSub,
      contactMethod: 'whatsapp',
      message: '',
      consent: false,
    },
  });

  const selectedService = form.watch('service');
  const subKeys =
    services.find((s) => s.slug === selectedService)?.subServiceKeys ?? [];

  React.useEffect(() => {
    form.resetField('subService', { defaultValue: '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedService]);

  async function onSubmit(data: RequestFormValues) {
    setIsSubmitting(true);
    try {
      let serviceLabel = data.service;
      try {
        const svc = services.find((s) => s.slug === data.service);
        if (svc) serviceLabel = tServices(svc.titleKey);
      } catch { /* fallback to slug */ }
      let subServiceLabel = '';
      if (data.subService) {
        try {
          subServiceLabel = tServices(data.subService as never);
        } catch { /* leave blank */ }
      }
      const result = await submitServiceRequest({
        ...data,
        serviceLabel,
        subServiceLabel,
      });
      if (result.success) {
        const confetti = (await import('canvas-confetti')).default;
        const isMobile =
          typeof window !== 'undefined' &&
          window.matchMedia('(max-width: 768px)').matches;
        confetti({
          particleCount: isMobile ? 70 : 120,
          spread: 75,
          origin: { y: 0.65 },
          colors: ['#059669', '#65A30D', '#F59E0B'],
          disableForReducedMotion: true,
        });
        toast({
          title: t('successTitle'),
          description: t('successDescription'),
        });
        setReference(result.reference ?? null);
        setCopied(false);
        form.reset();
      } else {
        toast({
          variant: 'destructive',
          title: t('failTitle'),
          description: result.error || t('failDescription'),
        });
      }
    } catch (error) {
      console.error('Submission Error:', error);
      toast({
        variant: 'destructive',
        title: t('errorTitle'),
        description: t('errorDescription'),
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card className="bg-card/80 backdrop-blur-xl border-border/60 shadow-[0_12px_40px_rgba(0,0,0,0.08)] overflow-hidden">
      <CardHeader className="pb-3">
        <CardTitle className="font-headline text-2xl text-center">{t('service')}</CardTitle>
      </CardHeader>
      <CardContent className="p-6 md:p-8">
        {reference !== undefined ? (
          <div className="flex flex-col items-center text-center py-6 space-y-5">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/15 text-primary border border-primary/25">
              <CheckCircle2 className="h-8 w-8" />
            </span>
            <div>
              {/* Bookings land as CRM leads (no reference yet); the reference is
                  issued when staff convert the lead into a service request. */}
              <h3 className="text-xl font-bold font-headline">
                {reference ? t('referenceTitle') : t('receivedTitle')}
              </h3>
              <p className="text-muted-foreground mt-1 max-w-sm">
                {reference ? t('referenceDesc') : t('receivedDesc')}
              </p>
            </div>
            {reference && (
              <div className="flex items-center gap-2 rounded-2xl border border-dashed border-primary/50 bg-primary/[0.06] px-5 py-3">
                <span className="font-mono text-lg font-bold tracking-wide" dir="ltr">{reference}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="rounded-full"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(reference);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    } catch { /* clipboard unavailable */ }
                  }}
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  <span className="ms-1 text-xs">{copied ? t('copiedButton') : t('copyButton')}</span>
                </Button>
              </div>
            )}
            <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
              {reference && (
                <Button asChild size="lg" className="rounded-full">
                  <Link href={`/track?ref=${encodeURIComponent(reference)}`}>{t('trackLink')}</Link>
                </Button>
              )}
              <Button
                type="button"
                size="lg"
                variant="outline"
                className="rounded-full"
                onClick={() => { setReference(undefined); setCopied(false); }}
              >
                {t('sendAnother')}
              </Button>
            </div>
          </div>
        ) : (
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid md:grid-cols-2 gap-6">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('fullName')}</FormLabel>
                    <FormControl>
                      <Input placeholder={t('fullNamePlaceholder')} className="min-h-[48px]" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('phone')}</FormLabel>
                    <FormControl>
                      <Input placeholder={t('phonePlaceholder')} dir="ltr" className="min-h-[48px]" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('email')}</FormLabel>
                  <FormControl>
                    <Input placeholder={t('emailPlaceholder')} dir="ltr" className="min-h-[48px]" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid md:grid-cols-2 gap-6">
              <FormField
                control={form.control}
                name="service"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('service')}</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger className="min-h-[48px]">
                          <SelectValue placeholder={t('servicePlaceholder')} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {services.map((service) => (
                          <SelectItem key={service.slug} value={service.slug}>
                            {tServices(`${service.slug}.title`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="subService"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('subService')}</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value} disabled={subKeys.length === 0}>
                      <FormControl>
                        <SelectTrigger className="min-h-[48px]">
                          <SelectValue placeholder={t('subServicePlaceholder')} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {subKeys.map((subKey) => (
                          <SelectItem key={subKey} value={subKey}>
                            {tServices(subKey)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="contactMethod"
              render={({ field }) => (
                <FormItem className="space-y-3">
                  <FormLabel>{t('contactMethod')}</FormLabel>
                  <FormControl>
                    <RadioGroup
                      onValueChange={field.onChange}
                      defaultValue={field.value}
                      className="flex flex-wrap items-center gap-x-6 gap-y-3"
                    >
                      <FormItem className="flex items-center space-x-3 space-y-0 rtl:space-x-reverse">
                        <FormControl>
                          <RadioGroupItem value="call" />
                        </FormControl>
                        <FormLabel className="font-normal">{t('contactCall')}</FormLabel>
                      </FormItem>
                      <FormItem className="flex items-center space-x-3 space-y-0 rtl:space-x-reverse">
                        <FormControl>
                          <RadioGroupItem value="whatsapp" />
                        </FormControl>
                        <FormLabel className="font-normal">{t('contactWhatsapp')}</FormLabel>
                      </FormItem>
                      <FormItem className="flex items-center space-x-3 space-y-0 rtl:space-x-reverse">
                        <FormControl>
                          <RadioGroupItem value="email" />
                        </FormControl>
                        <FormLabel className="font-normal">{t('contactEmail')}</FormLabel>
                      </FormItem>
                    </RadioGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="message"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('details')}</FormLabel>
                  <FormControl>
                    <Textarea placeholder={t('detailsPlaceholder')} className="min-h-[140px]" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="consent"
              render={({ field }) => (
                <FormItem className="flex flex-row items-start gap-3 space-y-0">
                  <FormControl>
                    <input
                      id="booking-consent"
                      type="checkbox"
                      checked={field.value}
                      onChange={(e) => field.onChange(e.target.checked)}
                      onBlur={field.onBlur}
                      name={field.name}
                      ref={field.ref}
                      className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
                    />
                  </FormControl>
                  <div className="space-y-1">
                    <label htmlFor="booking-consent" className="text-sm leading-snug text-muted-foreground">
                      {t('consent')}
                    </label>
                    <FormMessage />
                  </div>
                </FormItem>
              )}
            />
            <Button type="submit" size="lg" className="w-full rounded-full shadow-[0_8px_24px_hsl(var(--primary)/0.30)] min-h-[52px]" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isSubmitting ? t('submittingButton') : t('submitButton')}
            </Button>
          </form>
        </Form>
        )}
      </CardContent>
    </Card>
  );
}
