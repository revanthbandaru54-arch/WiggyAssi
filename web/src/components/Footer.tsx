import React from 'react'
import {
  DOCS_ARCH_URL,
  DOCS_FRAMEWORK_URL,
  LICENSE_URL,
  RELEASE_URL,
  REPO_URL
} from '../data/wiggyData'

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-white/[0.06] py-10">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 text-xs text-zinc-500 sm:flex-row sm:items-center sm:px-6">
        <div>
          <span className="font-medium text-zinc-300">WiggyAssi</span> · Built with React,
          TypeScript, Tailwind CSS &amp; Electron.
        </div>

        <div className="flex flex-wrap items-center gap-5">
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="hover:text-zinc-200">
            GitHub
          </a>
          <a href={RELEASE_URL} target="_blank" rel="noreferrer" className="hover:text-zinc-200">
            Releases v1.0.0
          </a>
          <a href={DOCS_ARCH_URL} target="_blank" rel="noreferrer" className="hover:text-zinc-200">
            Architecture
          </a>
          <a
            href={DOCS_FRAMEWORK_URL}
            target="_blank"
            rel="noreferrer"
            className="hover:text-zinc-200"
          >
            Framework Decisions
          </a>
          <a href={LICENSE_URL} target="_blank" rel="noreferrer" className="hover:text-zinc-200">
            MIT License
          </a>
        </div>
      </div>
    </footer>
  )
}
