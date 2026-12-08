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
  content: `East Pole is a quiet place to write. This first document shows you around. It's yours like any other: change it, add to it, or delete it when you no longer need it.

## Find your way around

- **My documents**, in the sidebar on the left, lists your folders and documents. Click a document to open it. Click the arrow beside a folder to show or hide what's inside.
- **New document** and **New folder**, just below the list, start a new one. Click its title to name it.
- Click a folder's name to open it. There you can rename it, put it inside another folder, add documents to it, or delete it. Deleting a folder never deletes what's in it: everything moves up a level.
- To move a document into a folder, use the **Folder** menu at the top of the document.
- To keep a document close at hand, click the star beside it in the sidebar, or **Bookmark** at the top right of the document. It then also appears under **Bookmarks** at the top of the sidebar, while staying in its own folder. Click the star again to remove the bookmark.
- **Background**, at the top of a document, puts a photo behind it. Pick one of the examples, or upload your own image (PNG, JPEG, WebP or GIF, up to 5 MB). Only you can see the images you upload.
- **Insert image**, at the top of a document, puts a picture into your text where the cursor is. You can also paste or drag an image straight into the text. PNG, JPEG, WebP or GIF, up to 5 MB. Only you can see the images you upload.
- **Read from image** turns the words in a photo, such as a page of notes, into text you can edit. It adds the text, not the picture. The photo is read by an outside service, so avoid private or sensitive pictures.
- **Delete**, at the top right of a document, removes it for good.
- **Settings** is at the bottom of the sidebar.
- Below Settings are the email address you signed in with and a **Sign out** button.

## Write

Click anywhere in a document and start typing. East Pole saves your title and text to your account as you type: watch for **Saved** at the top of the page.

There are no toolbars to hunt through. East Pole uses Markdown, so you format as you type.

- Start a line with \`#\` and a space for a heading. Use \`##\` or \`###\` for smaller ones.
- Start a line with \`-\` and a space for a bulleted list, or \`1.\` and a space for a numbered list.
- Start a line with \`>\` and a space for a quote.
- Type \`---\` at the start of an empty line for a dividing line.
- Type three backticks and a space for a code block.
- Wrap text in \`**\` for **bold**, in \`*\` for *italics*, in \`~~\` for ~~strikethrough~~, and in backticks for \`code\`.

**Try it now.** Click at the end of this sentence, press Enter, and type \`##\` followed by a space.

## Bookmark a spot

Click in the text where you want to come back to, then choose **Bookmark** at the top of the page and give it a short name. It appears in the column on the right, and a blue dot appears in the margin beside that line.

- Click a name in the column to jump back to that spot. The page scrolls there and your cursor goes with it.
- Click the **×** beside a name to remove that bookmark. Your text is not touched.
- The dot follows its words as you edit around it. Bookmarks are saved with the document, so they are there when you come back.

## Bring in text from a picture

Choose **Import image** to read the text out of a picture instead of typing it.

1. Pick one PNG or JPEG, up to 1 MB.
2. Choose **Read text**. The image is read by a third-party service, so avoid private or sensitive pictures.
3. Check the Markdown it found. Lines the engine was unsure about are listed for you.
4. Insert it into an empty document, add it to the end, or replace what is already there. Cancelling, or any error, leaves your document exactly as it was.

## Keyboard shortcuts

Use Cmd on a Mac, and Ctrl on Windows and Linux.

- **Bold:** Cmd/Ctrl + B
- **Italics:** Cmd/Ctrl + I
- **Strikethrough:** Cmd/Ctrl + Shift + S
- **Code:** Cmd/Ctrl + E
- **Undo:** Cmd/Ctrl + Z
- **Redo:** Cmd/Ctrl + Shift + Z

## Your account

- Your documents are private. Only you can see them, and only after you sign in.
- On a shared computer, sign out from the bottom of the sidebar when you're done.
`,
};
