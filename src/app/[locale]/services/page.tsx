
'use client';

import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { services } from '@/lib/data';
import { useTranslations } from 'next-intl';
import { motion } from 'framer-motion';
import TiltCard from '@/components/tilt-card';

export default function ServicesPage() {
  const tPage = useTranslations('ServicesPage');
  const tServices = useTranslations('Services');
  const tGeneral = useTranslations('General');
  
  return (
    <div className="container py-16">
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="text-center mb-12">
        <h1 className="text-4xl md:text-5xl font-bold font-headline text-primary">{tPage('title')}</h1>
        <p className="text-lg text-muted-foreground mt-4 max-w-3xl mx-auto">
          {tPage('subtitle')}
        </p>
      </motion.div>

      <motion.div initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.07 }}}} className="flex flex-wrap justify-center gap-8" style={{ perspective: 1200 } as any}>
        {services.map((service) => (
          <motion.div key={service.slug} variants={{ hidden: { opacity: 0, y: 22 }, show: { opacity: 1, y: 0 }}} className="w-full sm:w-auto sm:basis-[calc(50%-1rem)] lg:basis-[calc(33.333%-1.34rem)]">
            <TiltCard className="h-full">
              <Card className="flex flex-col text-center glow-border bg-white dark:bg-card h-full overflow-hidden shadow-sm">
                <CardHeader>
                  <motion.div className="mx-auto bg-primary/15 text-emerald-900 dark:bg-primary/10 dark:text-primary border border-primary/20 rounded-full p-4 w-fit mb-4" animate={{ y: [0, -4, 0] }} transition={{ duration: 3, repeat: Infinity }}>
                    <service.icon className="w-10 h-10" />
                  </motion.div>
                  <CardTitle className="font-headline text-2xl">{tServices(service.titleKey)}</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col flex-grow">
                  <p className="text-muted-foreground mb-6 flex-grow">{tServices(service.descriptionKey)}</p>
                  <Button asChild variant="outline" className="mt-auto rounded-full">
                    <Link href={`/services/${service.slug}`}>{tGeneral('viewDetails')}</Link>
                  </Button>
                </CardContent>
              </Card>
            </TiltCard>
          </motion.div>
        ))}
      </motion.div>
    </div>
  );
}
