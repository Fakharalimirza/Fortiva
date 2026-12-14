import {
  Body,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
  Tailwind,
} from '@react-email/components';
import type { ServiceRequestData } from '@/app/[locale]/booking/request-actions';

interface AdminServiceRequestEmailProps {
  data: ServiceRequestData;
}

export default function AdminServiceRequestEmail({ data }: AdminServiceRequestEmailProps) {
  const previewText = `New Service Request from ${data.name}`;

  return (
    <Html>
      <Head />
      <Preview>{previewText}</Preview>
      <Tailwind>
        <Body className="bg-gray-100 my-auto mx-auto font-sans">
          <Container className="border border-solid border-gray-200 rounded my-10 mx-auto p-8 w-full max-w-2xl bg-white shadow-sm">
            <Section className="mt-4 text-center">
              <Text className="text-2xl font-bold m-0" style={{ color: '#0F1F3D', letterSpacing: '4px' }}>
                FORTIVA
              </Text>
              <Text className="text-gray-500 text-xs m-0">Documents Clearing Services</Text>
            </Section>

            <Heading className="text-black text-2xl font-bold text-center p-0 my-8 mx-0">
              New Service Request
            </Heading>

            <Text className="text-black text-base leading-6">
              A new service request has been submitted on fortivaservice.com. Please review the details below and follow up with the customer promptly.
            </Text>

            <Section className="border border-solid border-gray-200 rounded-md p-6 my-8">
              <Heading as="h2" className="text-black text-xl font-semibold m-0">Customer Details</Heading>
              <Hr className="border border-solid border-gray-200 my-4 mx-0 w-full" />
              <Text className="text-black text-base leading-6 m-0"><strong>Name:</strong> {data.name}</Text>
              <Text className="text-black text-base leading-6 m-0"><strong>Phone:</strong> {data.phone}</Text>
              {data.email && (
                <Text className="text-black text-base leading-6 m-0"><strong>Email:</strong> {data.email}</Text>
              )}
              <Text className="text-black text-base leading-6 m-0"><strong>Preferred contact:</strong> {data.contactMethod}</Text>
            </Section>

            <Section className="border border-solid border-gray-200 rounded-md p-6 my-8">
               <Heading as="h2" className="text-black text-xl font-semibold m-0">Request Details</Heading>
               <Hr className="border border-solid border-gray-200 my-4 mx-0 w-full" />
               <Text className="text-black text-base leading-6 m-0"><strong>Service:</strong> {data.serviceLabel}</Text>
               {data.subServiceLabel && (
                 <Text className="text-black text-base leading-6 m-0"><strong>Sub-service:</strong> {data.subServiceLabel}</Text>
               )}
            </Section>

            {data.message && (
              <Section className="border border-solid border-gray-200 rounded-md p-6 my-8">
                <Heading as="h2" className="text-black text-xl font-semibold m-0">Message</Heading>
                 <Hr className="border border-solid border-gray-200 my-4 mx-0 w-full" />
                <Text className="text-black text-base leading-6">{data.message}</Text>
              </Section>
            )}

             <Text className="text-center text-gray-500 text-xs">
              © {new Date().getFullYear()} Fortiva Conveniencer Documents Clearing Services EST. All Rights Reserved.
            </Text>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
}
