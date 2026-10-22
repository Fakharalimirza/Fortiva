import { type LucideIcon, ClipboardCheck, Copy, DraftingCompass, Languages, Keyboard, Stamp } from 'lucide-react';

export interface Service {
  slug: string;
  titleKey: `${string}.title`;
  descriptionKey: `${string}.description`;
  icon: LucideIcon;
  detailsKey: `${string}.details`;
  subServiceKeys: `${string}.subServices.${string}`[];
  image: string;
  dataAiHint: string;
}

// Fortiva licensed activities (Trade License No. 1653193).
// Sub-services are generic offerings for review — confirm before launch.
export const services: Service[] = [
  {
    slug: 'documents-clearing',
    titleKey: 'documents-clearing.title',
    descriptionKey: 'documents-clearing.description',
    icon: ClipboardCheck,
    detailsKey: 'documents-clearing.details',
    subServiceKeys: [
        'documents-clearing.subServices.for_individuals',
        'documents-clearing.subServices.for_businesses',
        'documents-clearing.subServices.urgent_processing',
        'documents-clearing.subServices.status_followup',
    ],
    image: '/Images/service-placeholder.svg',
    dataAiHint: 'government documents paperwork',
  },
  {
    slug: 'documents-copying',
    titleKey: 'documents-copying.title',
    descriptionKey: 'documents-copying.description',
    icon: Copy,
    detailsKey: 'documents-copying.details',
    subServiceKeys: [
        'documents-copying.subServices.black_white',
        'documents-copying.subServices.color_copying',
        'documents-copying.subServices.bulk_orders',
    ],
    image: '/Images/service-placeholder.svg',
    dataAiHint: 'document copying machine',
  },
  {
    slug: 'maps-drawings-copying',
    titleKey: 'maps-drawings-copying.title',
    descriptionKey: 'maps-drawings-copying.description',
    icon: DraftingCompass,
    detailsKey: 'maps-drawings-copying.details',
    subServiceKeys: [
        'maps-drawings-copying.subServices.large_format',
        'maps-drawings-copying.subServices.drawing_reproduction',
        'maps-drawings-copying.subServices.bulk_orders',
    ],
    image: '/Images/service-placeholder.svg',
    dataAiHint: 'architectural drawings maps',
  },
  {
    slug: 'translation-editing',
    titleKey: 'translation-editing.title',
    descriptionKey: 'translation-editing.description',
    icon: Languages,
    detailsKey: 'translation-editing.details',
    subServiceKeys: [
        'translation-editing.subServices.document_translation',
        'translation-editing.subServices.legal_translation',
        'translation-editing.subServices.editing',
        'translation-editing.subServices.proofreading',
    ],
    image: '/Images/service-placeholder.svg',
    dataAiHint: 'translation dictionary languages',
  },
  {
    slug: 'typing-photocopying',
    titleKey: 'typing-photocopying.title',
    descriptionKey: 'typing-photocopying.description',
    icon: Keyboard,
    detailsKey: 'typing-photocopying.details',
    subServiceKeys: [
        'typing-photocopying.subServices.arabic_typing',
        'typing-photocopying.subServices.english_typing',
        'typing-photocopying.subServices.photocopying',
        'typing-photocopying.subServices.bulk_printing',
    ],
    image: '/Images/service-placeholder.svg',
    dataAiHint: 'typing keyboard office',
  },
  {
    slug: 'attestation-followup',
    titleKey: 'attestation-followup.title',
    descriptionKey: 'attestation-followup.description',
    icon: Stamp,
    detailsKey: 'attestation-followup.details',
    subServiceKeys: [
        'attestation-followup.subServices.certificate_attestation',
        'attestation-followup.subServices.mofa_attestation',
        'attestation-followup.subServices.embassy_attestation',
        'attestation-followup.subServices.status_tracking',
    ],
    image: '/Images/service-placeholder.svg',
    dataAiHint: 'certificate stamp attestation',
  }
];
