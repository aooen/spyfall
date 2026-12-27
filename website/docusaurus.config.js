/** @type {import('@docusaurus/types').Config} */
export default {
  title: 'Spyfall',
  favicon: 'mark.svg',
  url: 'https://ro.me.kr',
  // The server replaces this marker with BASE_PATH/docs when loading the site.
  baseUrl: '/__spyfall_docs__/',
  trailingSlash: true,
  onBrokenLinks: 'throw',
  i18n: { defaultLocale: 'en', locales: ['en', 'ko'] },
  presets: [
    [
      'classic',
      {
        blog: false,
        pages: false,
        sitemap: false,
        docs: { routeBasePath: '/', sidebarPath: './sidebars.js' },
        theme: { customCss: './custom.css' },
      },
    ],
  ],
  themeConfig: {
    colorMode: { defaultMode: 'dark' },
    navbar: {
      title: 'Spyfall',
      items: [
        { type: 'localeDropdown', position: 'right' },
        { href: 'https://github.com/aooen/spyfall', label: 'GitHub', position: 'right' },
      ],
    },
  },
}
