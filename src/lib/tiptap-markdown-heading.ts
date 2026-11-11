import { Extension } from '@tiptap/react'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { Plugin, PluginKey } from '@tiptap/pm/state'

const markdownHeadingKey = new PluginKey('markdownHeading')

/**
 * Turns a paragraph that starts with 1–6 hashes and a space into that heading level.
 * # H1, ## H2, ### H3, #### H4, ##### H5, ###### H6
 */
export const MarkdownHeading = Extension.create({
    name: 'markdownHeading',
    addProseMirrorPlugins() {
        return [
            new Plugin({
                key: markdownHeadingKey,
                appendTransaction(transactions, _oldState, newState) {
                    if (!transactions.some((transaction) => transaction.docChanged)) return null
                    if (transactions.some((transaction) => transaction.getMeta(markdownHeadingKey))) return null

                    const headingType = newState.schema.nodes.heading
                    if (!headingType) return null

                    const matches: { pos: number; level: number; cut: number; node: ProseMirrorNode }[] = []

                    newState.doc.descendants((node, pos) => {
                        if (node.type.name !== 'paragraph') return
                        const match = /^(#{1,6}) ([\s\S]*)$/.exec(node.textContent)
                        if (!match) return
                        matches.push({
                            pos,
                            level: match[1].length,
                            cut: match[1].length + 1,
                            node,
                        })
                    })

                    if (matches.length === 0) return null

                    let tr = newState.tr.setMeta(markdownHeadingKey, true)
                    for (let i = matches.length - 1; i >= 0; i--) {
                        const { pos, level, cut, node } = matches[i]
                        const attrs: { level: number; textAlign?: string } = { level }
                        if (node.attrs.textAlign) attrs.textAlign = node.attrs.textAlign
                        const heading = headingType.create(attrs, node.content.cut(cut))
                        tr = tr.replaceWith(pos, pos + node.nodeSize, heading)
                    }
                    return tr
                },
            }),
        ]
    },
})
