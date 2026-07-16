import type { ProjectSpec } from '@zlevel/types'

export function generatePackageJson(spec: ProjectSpec): string {
  const pkg = {
    name: spec.brandName.toLowerCase().replace(/[^a-z0-9]/g, '-') + '-site',
    version: '0.1.0',
    private: true,
    scripts: {
      dev: 'next dev',
      build: 'next build',
      start: 'next start',
    },
    dependencies: {
      next: '^14.2.21',
      react: '^18.3.1',
      'react-dom': '^18.3.1',
      'framer-motion': '^11.15.0',
      clsx: '^2.1.1',
    },
    devDependencies: {
      '@types/react': '^18.3.12',
      '@types/react-dom': '^18.3.1',
      typescript: '^5.6.3',
      tailwindcss: '^3.4.16',
      autoprefixer: '^10.4.20',
      postcss: '^8.4.49',
    },
  }
  return JSON.stringify(pkg, null, 2)
}
