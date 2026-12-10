
'use client';

import * as React from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useLocale, useTranslations } from 'next-intl';
import { motion } from 'framer-motion';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Phone, Mail, MapPin, Clock, Loader2, ChevronRight, CheckCircle2, Navigation } from 'lucide-react';
import { Form, FormControl, FormField, FormItem, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import { submitContactForm } from './actions';
import { useSiteSettings } from '@/components/site-settings-provider';

export default function ContactPage() {
  const t = useTranslations('ContactPage');
  const tHeader = useTranslations('Header');
  const locale = useLocale();
  const settings = useSiteSettings();
  const WHATSAPP = settings.whatsapp;
  const MAPS_URL = settings.mapsUrl;
  const isRtl = locale === 'ar';
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [sent, setSent] = React.useState(false);

  const methods = [
    { icon: Phone, label: t('quickCall'), value: settings.phone, href: settings.phoneHref, ltr: true },
    {
      icon: ({ className }: { className?: string }) => (
        <svg aria-hidden="true" viewBox="0 0 448 512" className={className} fill="currentColor">
          <path d="M380.9 97.1C339 55.1 283.2 32 223.9 32c-122.4 0-222 99.6-222 222 0 39.1 10.2 77.3 29.6 111L0 480l117.7-30.9c32.4 17.7 68.9 27 106.1 27h.1c122.3 0 224.1-99.6 224.1-222 0-59.3-25.2-115-67.1-157zm-157 341.6c-33.8 0-65.7-11.8-90.3-32.5l-6.7-4-67.1 17.5L52.4 352l-4.4-7c-18.6-29.4-28.2-63.3-28.2-98.2 0-101.7 82.8-184.5 184.6-184.5 49.3 0 95.6 19.2 130.4 54.1 34.8 34.9 56.2 81.2 56.1 130.5 0 101.8-84.9 184.6-186.6 184.6zm101.2-138.2c-5.5-2.8-32.8-16.2-37.9-18-5.1-1.9-8.8-2.8-12.5 2.8-3.7 5.6-14.3 18-17.6 21.8-3.2 3.7-6.5 4.2-12 1.4-32.6-16.3-54-29.1-75.5-66-5.7-9.8 5.7-9.1 16.3-30.3 1.8-3.7.9-6.9-.5-9.7-1.4-2.8-12.5-30.1-17.1-41.2-4.5-10.8-9.1-9.3-12.5-9.5-3.2-.2-6.9-.2-10.6-.2-3.7 0-9.7 1.4-14.8 6.9-5.1 5.6-19.4 19-19.4 46.3 0 27.3 19.9 53.7 22.6 57.4 2.8 3.7 39.1 59.7 94.8 83.8 35.2 15.2 49 16.5 66.6 13.9 10.7-1.6 32.8-13.4 37.4-26.4 4.6-13 4.6-24.1 3.2-26.4-1.3-2.5-5-3.9-10.5-6.6z" />
        </svg>
      ),
      label: t('quickWhatsApp'),
      value: t('chatOnWhatsApp'),
      href: WHATSAPP,
      ltr: false,
      external: true,
    },
    { icon: Mail, label: t('quickEmail'), value: settings.email, href: `mailto:${settings.email}`, ltr: true },
  ];

  const formSchema = z.object({
    name: z.string().min(2, { message: t('formValidation.nameRequired') }),
    email: z.string().email({ message: t('formValidation.emailInvalid') }),
    phone: z.string().max(30, { message: t('formValidation.phoneInvalid') }).optional().or(z.literal('')),
    subject: z.string().min(3, { message: t('formValidation.subjectRequired') }),
    message: z.string().min(10, { message: t('formValidation.messageRequired') }),
    consent: z.boolean().refine((v) => v === true, { message: t('formValidation.consentRequired') }),
  });

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      subject: '',
      message: '',
      consent: false,
    },
  });

  async function onSubmit(values: z.infer<typeof formSchema>) {
    setIsSubmitting(true);
    try {
      const result = await submitContactForm(values);
      if (result.success) {
        const confetti = (await import('canvas-confetti')).default;
        const isMobile = window.matchMedia('(max-width: 768px)').matches;
        confetti({
          particleCount: isMobile ? 70 : 120,
          spread: 75,
          origin: { y: 0.65 },
          colors: ['#059669', '#65A30D', '#F59E0B'],
          disableForReducedMotion: true,
        });
        toast({
          title: t('formStatus.successTitle'),
          description: t('formStatus.successDescription'),
        });
        form.reset();
        setSent(true);
      } else {
        throw new Error(result.error);
      }
    } catch (error) {
      toast({
        variant: 'destructive',
        title: t('formStatus.errorTitle'),
        description: t('formStatus.errorDescription'),
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="relative overflow-hidden">
      <div className="absolute -top-32 -right-32 w-[30rem] h-[30rem] bg-primary/15 dark:bg-primary/10 blur-[80px] rounded-full pointer-events-none" />

      <div className="container py-10 md:py-16 relative">
        {/* Breadcrumbs */}
        <nav
          aria-label="Breadcrumb"
          style={{ flexWrap: 'nowrap', whiteSpace: 'nowrap' }}
          className="mb-6 flex w-full max-w-full flex-nowrap items-center gap-1.5 overflow-hidden text-sm text-muted-foreground"
        >
          <Link href="/" className="shrink-0 hover:text-primary transition-colors">{tHeader('home')}</Link>
          <ChevronRight className={`h-4 w-4 shrink-0 ${isRtl ? 'rotate-180' : ''}`} />
          <span className="min-w-0 truncate text-foreground font-medium">{tHeader('contact')}</span>
        </nav>

        {/* Centered hero */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="text-center max-w-3xl mx-auto"
        >
          <span className="inline-block text-[13px] font-bold tracking-widest uppercase text-emerald-800 dark:text-primary bg-primary/10 border border-primary/20 rounded-full px-3 py-1 mb-3">
            {t('eyebrow')}
          </span>
          <h1 className="text-4xl md:text-5xl font-bold font-headline text-emerald-950 dark:text-primary leading-tight">
            {t('title')}
          </h1>
          <p className="text-base md:text-lg text-muted-foreground mt-4 leading-relaxed">
            {t('subtitle')}
          </p>
          <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/[0.07] px-4 py-2 text-sm font-medium text-emerald-900 dark:text-primary">
            <Clock className="w-4 h-4" />
            {t('responsePromise')}
          </div>
        </motion.div>

        {/* Methods grid – the hero */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 md:gap-5 mt-8 md:mt-10">
          {methods.map((m, i) => (
            <motion.a
              key={m.label}
              href={m.href}
              target={m.external ? '_blank' : undefined}
              rel={m.external ? 'noopener noreferrer' : undefined}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 + i * 0.08, duration: 0.45 }}
              whileTap={{ scale: 0.98 }}
              className="group flex flex-col items-center text-center gap-2 rounded-3xl border border-border bg-white dark:bg-card px-6 py-7 shadow-md transition-all hover:border-primary/40 hover:shadow-lg min-h-[150px] justify-center"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 text-emerald-900 dark:bg-primary/10 dark:text-primary border border-primary/20 transition-transform duration-200 group-active:scale-95">
                <m.icon className="h-6 w-6" />
              </span>
              <span className="text-[13px] font-bold uppercase tracking-widest text-muted-foreground">{m.label}</span>
              <span className="font-bold text-[17px] leading-snug break-all" dir={m.ltr ? 'ltr' : undefined}>{m.value}</span>
            </motion.a>
          ))}
        </div>

        {/* Content: form + visit stack (natural heights) */}
        <div className="grid lg:grid-cols-12 gap-6 md:gap-8 items-start mt-10 md:mt-14">
          {/* Form */}
          <Card className="lg:col-span-7 flex flex-col bg-white dark:bg-card border-border shadow-md">
            <CardHeader>
              <CardTitle className="font-headline text-2xl text-center">{t('formTitle')}</CardTitle>
            </CardHeader>
            <CardContent className="flex-grow flex flex-col p-6 pt-0">
              {sent ? (
                <div className="flex flex-col items-center justify-center text-center py-10 space-y-4">
                  <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/15 text-emerald-800 dark:text-primary border border-primary/25">
                    <CheckCircle2 className="h-8 w-8" />
                  </span>
                  <h3 className="text-xl font-bold font-headline">{t('sentTitle')}</h3>
                  <p className="text-muted-foreground max-w-sm">{t('sentDesc')}</p>
                  <Button variant="outline" className="rounded-full mt-2" onClick={() => setSent(false)}>
                    {t('sendAnother')}
                  </Button>
                </div>
              ) : (
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3 flex flex-col flex-grow">
                    <FormField
                      control={form.control}
                      name="name"
                      render={({ field }) => (
                        <FormItem>
                          <FormControl>
                            <Input placeholder={t('namePlaceholder')} className="min-h-[44px]" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <FormField
                        control={form.control}
                        name="email"
                        render={({ field }) => (
                          <FormItem>
                            <FormControl>
                              <Input type="email" placeholder={t('emailPlaceholder')} className="min-h-[44px]" {...field} />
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
                            <FormControl>
                              <Input type="tel" dir="ltr" placeholder={t('phonePlaceholder')} className="min-h-[44px]" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                    <FormField
                      control={form.control}
                      name="subject"
                      render={({ field }) => (
                        <FormItem>
                          <FormControl>
                            <Input placeholder={t('subjectPlaceholder')} className="min-h-[44px]" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="message"
                      render={({ field }) => (
                        <FormItem className="flex-grow flex flex-col">
                          <FormControl>
                            <Textarea placeholder={t('messagePlaceholder')} className="flex-grow min-h-[150px]" {...field} />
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
                              id="contact-consent"
                              type="checkbox"
                              checked={field.value}
                              onChange={(e) => field.onChange(e.target.checked)}
                              onBlur={field.onBlur}
                              name={field.name}
                              ref={field.ref}
                              className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
                              aria-describedby={form.formState.errors.consent ? 'contact-consent-error' : undefined}
                            />
                          </FormControl>
                          <div className="space-y-1">
                            <label htmlFor="contact-consent" className="text-sm leading-snug text-muted-foreground">
                              {t('consent')}
                            </label>
                            <FormMessage id="contact-consent-error" />
                          </div>
                        </FormItem>
                      )}
                    />
                    <Button type="submit" size="lg" disabled={isSubmitting} className="mt-auto rounded-full min-h-[52px]">
                      {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      {isSubmitting ? t('sendingButton') : t('sendButton')}
                    </Button>
                  </form>
                </Form>
              )}
            </CardContent>
          </Card>

          {/* Visit + hours + map stack */}
          <div className="lg:col-span-5 flex flex-col gap-4 md:gap-5">
            <div className="rounded-3xl border border-border bg-white dark:bg-card p-5 shadow-md">
              <div className="flex items-center gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-emerald-900 dark:bg-primary/10 dark:text-primary border border-primary/20">
                  <MapPin className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-bold text-[15px] leading-snug">{settings.address}</p>
                  <a href={MAPS_URL} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-emerald-800 dark:text-primary hover:underline">
                    {t('getDirections')}
                  </a>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-border bg-white dark:bg-card p-5 shadow-md">
              <div className="flex items-center gap-3 mb-3">
                <Clock className="h-5 w-5 text-emerald-800 dark:text-primary" />
                <span className="font-bold">{t('officeHours')}</span>
              </div>
              <ul className="text-[15px] space-y-2 text-muted-foreground">
                <li className="flex justify-between gap-2"><strong className="text-foreground">{t('workHours.mon_fri')}</strong> <span>{settings.hours.monFri}</span></li>
                <li className="flex justify-between gap-2"><strong className="text-foreground">{t('workHours.sat')}</strong> <span>{settings.hours.sat}</span></li>
                <li className="flex justify-between gap-2"><strong className="text-foreground">{t('workHours.sun')}</strong> <span>{settings.hours.sun}</span></li>
              </ul>
            </div>

            <div className="rounded-3xl overflow-hidden shadow-md border border-border">
              <iframe
                src={settings.mapsEmbed}
                width="100%"
                height="260"
                style={{ border: 0 }}
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                title="Dubai map"
              />
            </div>
          </div>
        </div>

        {/* WhatsApp conversion band */}
        <div className="mt-10 md:mt-14 rounded-3xl bg-green-600 dark:bg-green-700 p-6 md:p-8 shadow-lg text-center text-white relative overflow-hidden">
          <div className="absolute inset-0 opacity-10 pointer-events-none" style={{ backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)", backgroundSize: "20px 20px" }} />
          <p className="font-bold font-headline text-xl md:text-2xl relative">Prefer to chat?</p>
          <p className="opacity-90 mt-1 mb-5 relative">{t('responsePromise')}</p>
          <Button asChild size="lg" variant="secondary" className="rounded-full px-8 min-h-[52px] relative">
            <a href={WHATSAPP} target="_blank" rel="noopener noreferrer">
              {t('chatOnWhatsApp')}
            </a>
          </Button>
        </div>
      </div>
    </div>
  );
}
