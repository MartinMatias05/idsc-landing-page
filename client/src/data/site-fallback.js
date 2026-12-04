// Public information bundled with the frontend for use during API outages.
export const fallbackSite = {
  name: 'Infotech Development System Colleges, Inc.',
  abbreviation: 'IDSC',
  city: 'Ligao City',
  tagline: 'Empowering Futures with Dedicated Service',
  logo: { url: '/assets/brand/idsc-logo.png', alt: 'IDSC official logo' },
  searchPlaceholder: 'Search IDSC',
  headerCta: { label: 'Apply Now', href: '/admission/requirements' },
  contact: {
    email: 'idscollegesinc@gmail.com',
    phone: '09178812683',
    officeHours: 'For inquiries you can visit the school during office hours: Monday–Friday at 8am–4pm',
  },
  legal: {
    copyright: '© 2009–2026 Infotech Development System Colleges, Inc.',
    links: [
      { label: 'Privacy', href: '/privacy' },
      { label: 'Accessibility', href: '/accessibility' },
    ],
  },
};

export const fallbackNavigation = {
  primary: [
    {
      id: 'admission',
      label: 'Admission',
      href: null,
      children: [
        { label: 'Admission Requirement', href: '/admission/requirements' },
        { label: 'Alternative Payment Service', href: '/admission/payment-instructions' },
        { label: 'Estimated Tuition Fee', href: '/admission/tuition' },
      ],
    },
    {
      id: 'programs',
      label: 'Programs',
      href: null,
      children: [
        { label: 'College Course', href: '/programs/college' },
        { label: 'Senior High School', href: '/programs/shs' },
      ],
    },
    {
      id: 'about',
      label: 'About IDSC',
      href: null,
      children: [
        { label: 'About IDSC', href: '/about' },
        { label: 'Vision, Mission and Core Values', href: '/about/vision-mission' },
        { label: 'IDSC Hymn', href: '/about/hymn' },
      ],
    },
  ],
  footer: {
    heading: 'Explore',
    links: [
      { label: 'Admission', href: '/admission/requirements' },
      { label: 'Programs', href: '/programs/college' },
      { label: 'About IDSC', href: '/about' },
    ],
  },
};
