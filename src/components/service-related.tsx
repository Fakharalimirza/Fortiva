import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { services } from "@/lib/data";
import { getTranslations } from "next-intl/server";

export default async function ServiceRelated({
  currentSlug,
  locale,
}: {
  currentSlug: string;
  locale: string;
}) {
  const tServices = await getTranslations({ locale, namespace: "Services" });
  const tGeneral = await getTranslations({ locale, namespace: "General" });
  const others = services.filter((s) => s.slug !== currentSlug).slice(0, 4);

  return (
    <section className="mt-16 md:mt-20">
      <h2 className="text-2xl md:text-3xl font-bold font-headline mb-6">
        {tGeneral("relatedTitle")}
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {others.map((s) => (
          <Card
            key={s.slug}
            className="flex flex-col text-center glow-border bg-white dark:bg-card shadow-sm overflow-hidden"
          >
            <CardHeader className="pb-2">
              <div className="mx-auto bg-primary/15 text-emerald-900 dark:bg-primary/10 dark:text-primary border border-primary/20 rounded-full p-3 w-fit mb-3">
                <s.icon className="w-7 h-7" />
              </div>
              <CardTitle className="font-headline text-lg">{tServices(s.titleKey)}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col flex-grow">
              <p className="text-sm text-muted-foreground mb-4 flex-grow line-clamp-2">
                {tServices(s.descriptionKey)}
              </p>
              <Button asChild variant="outline" size="sm" className="rounded-full mt-auto">
                <Link href={`/services/${s.slug}`}>{tGeneral("viewDetails")}</Link>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}
