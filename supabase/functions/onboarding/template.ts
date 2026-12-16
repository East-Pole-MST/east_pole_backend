// The onboarding document every new account starts with.
//
// `content` is Markdown, rendered by the frontend's Tiptap editor (StarterKit +
// Markdown, no raw HTML). The page already shows `title` as its heading, so the
// content starts with a paragraph, not a `#` heading.
//
// Describe only what the app does today. When a feature lands (creating
// documents, saving, settings), add it here. Changes apply to accounts created
// after the function is redeployed; existing documents are not rewritten.

export const ONBOARDING_TEMPLATE = {
  // Stored in documents.template. Changing it would give existing users a
  // second onboarding document the next time the function is called for them.
  key: "onboarding",
  title: "Welcome to East Pole",
  content: `East Pole is designed to be a better text editor for writers, researchers, and the like. It offers quality-of-life features that should make navigating and working on documents seamless. 

## Get Familiar with East Pole

- **My documents**, in the sidebar on the left, shows your folders and documents. Click the arrow beside a folder to display its contents, and click a document to open it. 
- **New document** and **New folder** can be used to make new documents and folders.
- Click a folder's name to open it. Feel free to rename it, change its location (i.e. put it in another folder), add documents, or delete it. It's just a container, though, so the stuff inside won't be deleted.
- If you want to move a document into a folder, use the **Folder** option at the top of the document. This is similar to moving around folders. 
- If you use a document a lot and want it marked for easy access, click the "Star" option in the top right, and a shortcut will be made in the "Starred" section of the sidebar.
- Use the **Background** button at the top of a document to choose a background for your document. Pick a pre-made background or upload your own. 
- Use the **Insert image** button at the top of a document to add an image where your cursor has selected in the document. 
- Use the **Delete** button at the top right of a document to delete your document. 

## Write

Click in a document and type using your keyboard. Your progress will be auto-saved. 

ast Pole uses Markdown. Here are the shortcuts you should know:

- Start with \`#\` and then a space to make a heading. Use \`##\` or \`###\` for smaller headings. 
- Start with \`-\` and then a space for bullet points, or \`1.\` and a then space for a list that's numbered.
- Start with \`>\` and then a space for a quote.
- Use \`---\` and a space to a dividing line (on an empty line). 
- Use three backticks and then a space if you want to create a code block.
- Put text inside of these things for different results: \`**\` for **bold**, \`*\` for *italics*, \`~~\` for ~~strikethrough~~, and in backticks for \`code\`.

## Bookmarking

Click in the text where you want to put a bookmark, then choose **Bookmark** at the top of the page (name it if you want). It appears under **Bookmarks** in the sidebar. 

- Click a bookmark to jump to that spot. 
- Click the "x" beside a bookmark to delete it (your text will be untouched). 

## Turn an image into text

Use **Read from image** in the top of a document to grab the text from it and turn it into editable text in your document. 

1. Pick a PNG or JPEG (max of 1 MB). Avoid putting sensitive info through this. 
2. Click **Read text**, then add it to the document or replace the document. 

Use **Insert Image** instead to add the image itself instead of text, if you want. 

## Keyboard shortcuts

Use Ctrl on Windows and Linux, but Cmd on Mac.

- **Bold:** Cmd/Ctrl + B
- **Italics:** Cmd/Ctrl + I
- **Strikethrough:** Cmd/Ctrl + Shift + S
- **Code:** Cmd/Ctrl + E
- **Undo:** Cmd/Ctrl + Z
- **Redo:** Cmd/Ctrl + Shift + Z

## Final Notes

- Your documents are private and limited to your account. 
- You can sign out at the bottom of the sidebar.
`,
};
