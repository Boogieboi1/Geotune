import react from '@vitejs/plugin-react'
import { transformWithEsbuild } from 'vite'
import restart from 'vite-plugin-restart'
import fs from 'node:fs'
import path from 'node:path'

const getProjectImageUrls = () =>
{
    const directory = path.resolve(process.cwd(), 'public', 'Projects')
    const extensions = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif'])

    return fs.readdirSync(directory, { withFileTypes: true })
        .filter((entry) => entry.isFile() && extensions.has(path.extname(entry.name).toLowerCase()))
        .map((entry) => entry.name)
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
        .map((file) => `/Projects/${encodeURIComponent(file)}`)
}

export default {
    base: process.env.NODE_ENV === 'production' ? '/' : '/',
    root: 'src/',
    publicDir: '../public/',
    plugins:
    [
        {
            name: 'projects-image-manifest',
            configureServer(server)
            {
                server.middlewares.use('/projects.json', (_request, response) =>
                {
                    response.setHeader('Content-Type', 'application/json')
                    response.end(JSON.stringify(getProjectImageUrls()))
                })
            },
            generateBundle()
            {
                this.emitFile({
                    type: 'asset',
                    fileName: 'projects.json',
                    source: JSON.stringify(getProjectImageUrls()),
                })
            },
        },
        // Restart server on static/public file change
        restart({ restart: [ '../public/**', ] }),

        // React support
        react(),

        // .js file support as if it was JSX
        {
            name: 'load+transform-js-files-as-jsx',
            async transform(code, id)
            {
                if (!id.match(/src\/.*\.js$/))
                    return null

                return transformWithEsbuild(code, id, {
                    loader: 'jsx',
                    jsx: 'automatic',
                });
            },
        },
    ],
    server:
    {
        host: true, // Open to local network and display URL
        open: !('SANDBOX_URL' in process.env || 'CODESANDBOX_HOST' in process.env) // Open if it's not a CodeSandbox
    },
    build:
    {
        outDir: '../dist', // Output in the dist/ folder
        emptyOutDir: true, // Empty the folder first
        sourcemap: true, // Add sourcemap
        chunkSizeWarningLimit: 750, // Three.js core is a single 691 KB minified module.
        rollupOptions:
        {
            output:
            {
                manualChunks(id)
                {
                    const moduleId = id.replaceAll('\\', '/')
                    if (moduleId.includes('/node_modules/three/examples/'))
                        return 'three-addons'
                    if (moduleId.includes('/node_modules/three/build/'))
                        return 'three-core'
                    if (moduleId.includes('/node_modules/three-stdlib/'))
                        return 'three-stdlib'
                    if (moduleId.includes('/node_modules/@react-three/'))
                        return 'react-three'
                    if (
                        moduleId.includes('/node_modules/react/')
                        || moduleId.includes('/node_modules/react-dom/')
                        || moduleId.includes('/node_modules/scheduler/')
                    )
                        return 'react-vendor'
                },
            },
        },
    },
}