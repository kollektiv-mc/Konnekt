import { useState, useCallback, useRef, useEffect } from 'react'
import { ListConfigFiles, ReadConfigFile, WriteConfigFile } from '../../../wailsjs/go/main/App'
import type { ConfigFile } from '../../types'
import { errMsg } from '../../lib/ipc'

const DEFAULT_FILE = 'server.properties'

export function useConfigEditor(serverId: string) {
  const [files, setFiles] = useState<ConfigFile[]>([])
  const [loadingFiles, setLoadingFiles] = useState(false)
  const [listError, setListError] = useState<string | null>(null)

  const [selectedRelPath, setSelectedRelPathRaw] = useState<string | null>(null)
  const [content, setContent] = useState('')
  const [originalContent, setOriginalContent] = useState('')
  const [loadingContent, setLoadingContent] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const isDirty = content !== originalContent
  const selectedFile = files.find((f) => f.relPath === selectedRelPath) ?? null

  // Track last loaded path to avoid stale set after fast switching
  const loadingFor = useRef<string | null>(null)

  const refresh = useCallback(async () => {
    setLoadingFiles(true)
    setListError(null)
    try {
      const result = await ListConfigFiles(serverId)
      setFiles((result as ConfigFile[]) ?? [])
    } catch (e) {
      setListError(errMsg(e))
    } finally {
      setLoadingFiles(false)
    }
  }, [serverId])

  // The listing lives here rather than in FileList's mount effect, which ran on
  // an empty dependency array and so listed once for the life of the component.
  // After a server switch that left the previous server's tree on screen while
  // selectFile and save, which close over the current id, read and wrote the new
  // server (#234). Dashboard remounts a tile on switch now, but a component
  // should not depend on being remounted to be correct, and FileList is
  // presentational: it should not be the thing fetching.
  //
  // The selection is dropped with it. A relPath is only meaningful against the
  // tree it came from, and keeping it would leave the editor showing one
  // server's file contents under another server's list.
  //
  // The list is emptied too: the default file below opens off this list, and
  // against the previous server's it would read a file the new one may lack.
  useEffect(() => {
    setFiles([])
    setSelectedRelPathRaw(null)
    setContent('')
    setOriginalContent('')
    setSaveError(null)
    loadingFor.current = null
    refresh()
  }, [refresh])

  const selectFile = useCallback(
    async (relPath: string) => {
      if (relPath === selectedRelPath || relPath === loadingFor.current) return
      setSelectedRelPathRaw(relPath)
      setSaveError(null)
      setLoadingContent(true)
      loadingFor.current = relPath
      try {
        const text = await ReadConfigFile(serverId, relPath)
        if (loadingFor.current !== relPath) return // switched away
        setContent(text)
        setOriginalContent(text)
      } catch (e) {
        if (loadingFor.current !== relPath) return
        setContent('')
        setOriginalContent('')
        setSaveError(errMsg(e))
      } finally {
        if (loadingFor.current === relPath) setLoadingContent(false)
      }
    },
    [serverId, selectedRelPath],
  )

  // A server's own settings are what most visits are for, so they open
  // without a click. Nothing is chosen for a server that has no such file.
  useEffect(() => {
    if (!selectedRelPath && files.some((f) => f.relPath === DEFAULT_FILE)) {
      void selectFile(DEFAULT_FILE)
    }
  }, [files, selectedRelPath, selectFile])

  // Resolves false when the write failed, with the reason in saveError, so a
  // caller holding an action behind the save knows not to run it.
  const save = useCallback(async (): Promise<boolean> => {
    if (!selectedRelPath || !isDirty) return true
    setSaving(true)
    setSaveError(null)
    try {
      await WriteConfigFile(serverId, selectedRelPath, content)
      setOriginalContent(content)
      return true
    } catch (e) {
      setSaveError(errMsg(e))
      return false
    } finally {
      setSaving(false)
    }
  }, [serverId, selectedRelPath, content, isDirty])

  const revert = useCallback(() => {
    setContent(originalContent)
    setSaveError(null)
  }, [originalContent])

  return {
    files,
    loadingFiles,
    listError,
    refresh,
    selectedFile,
    selectedRelPath,
    selectFile,
    content,
    originalContent,
    setContent,
    isDirty,
    loadingContent,
    saving,
    saveError,
    save,
    revert,
  }
}
