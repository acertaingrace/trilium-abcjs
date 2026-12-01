/* ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
Adapted from trilium-drawio 0.7.7
(https://github.com/SiriusXT/trilium-drawio)
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~*/

// import library
const abcjs_editor = require('abcjs_editor_mermaidesque.js');

// ==================== Configuration ====================
const drawioConfig = {
	// Save a snapshot revision before opening the editor
	saveRevision: true,
}

// ~~~~~~~~~~~~~~~~~~~~~~~~ CSS ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
const styleContent = `
.scrolling-container:has(> .drawio-iframe)> :not(.drawio-iframe) {
    display: none;
}

.drawio-iframe {
    width: 100%;
    height: 100%;
}

.flex {
    display: flex;
    width: 100%;
}
#paper {
    flex-grow: 2;
    flex-basis: 50%;
}
#abc{
    height: 70vh;
    overflow-y: auto;
}
#overlay {
    position: relative;
    flex-basis: 50%
}
textarea {
    z-index: 2;
    inset: 0 0 auto;
    position: absolute;
    
    margin: 1em !important;
    padding: 1em;
    border: 0;
    
    height: 70vh;
    width: auto;
    resize: none;
    overflow-y: auto;
    
    background-color: transparent;
    font-size: .9em;
    font-family: var(--monospace-font-family);
    color: transparent;
    caret-color: red;
}
#invisibleText::selection {
    background: red;
    color: white;
}
pre code {
    font-size: .9em;
}
#savepanel {
    display: flex;
    position: sticky;
    bottom: 0;
    background: #2e3440;
}
#savediv {
    margin-right: 10vw;
}
#warndiv {
    width: 100%;
}
#warnings {
    overflow-y: auto;
    max-height: 15vh;
}
`;

const styleElement = document.createElement('style');
styleElement.textContent = styleContent;
document.head.appendChild(styleElement);


// ~~~~~~~~~~~~~~~~~~~~~~~ AUX. FUNCTIONS ~~~~~~~~~~~~~~~~~~~~~~~~~~
// save note (svg)
async function updateNote(noteId, fieldName, newValue) {
	const config = {
		title: {
			path: `/api/notes/${noteId}/title`,
			payload: { title: newValue },
			fallback: async (noteId, newValue) => {
				const note = await api.getNote(noteId);
				note.title = newValue;
				await note.save();
			}
		},
		content: {
			path: `/api/notes/${noteId}/data`,
			payload: { content: newValue },
			fallback: async (noteId, newValue) => {
				const note = await api.getNote(noteId);
				note.setContent(newValue);
				await note.save();
			}
		}
	}[fieldName];

	if (!config) return;

	try {
		await request('PUT', config.path, config.payload);
	} catch (err) {
		try {
			await api.runAsyncOnBackendWithManualTransactionHandling(
				config.fallback,
				[noteId, newValue]
			);
		} catch (e) {
			api.showMessage(`Failed to save note!`);
			throw e;
		}
	}
}

// ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ MAIN MODULE ~~~~~~~~~~~~~~~~~~~~~~~~
module.exports = class extends api.NoteContextAwareWidget {
	get position() {
		return 30;
	}

	static get parentWidget() {
		return 'note-detail-pane';
	}

    // widget enabled status
	isEnabled() {
		return super.isEnabled() && this.note?.mime === "image/svg+xml";
	}

    // builds widget's DOM
	doRender() {
		this.$widget = $(``);
		return this.$widget;
	}

    // check each note
	async refreshWithNote(note) {
		await this.initialized;

		const content = (await note.getBlob()).content;
        
        // limit widget to svg with originalfilename=abcjs.svg
        if (!(note.hasLabel("originalFileName")) || note.getLabel("originalFileName").value != "abcjs.svg") {
			this.removeEditButton();
			return;
		}
		await this.createEditButton();

		// check whether this is a newly created 'blank' svg
		const isNewlyCreated =
			Date.now() - (this.noteTypeChangeTime ?? new Date((await note.getMetadata()).utcDateCreated).getTime()) < 2000
			&& !/<(line|polyline|polygon|path)(\s|>)/i.test(content);

        // if blank, change title & automatically be in edit mode
		if (isNewlyCreated) {
			if (!note.title.includes("abcjs")) {
				updateNote(this.noteId, "title", note.title + ".abcjs.svg");
			}
			this.createDrawioEditor();
		}
	}

    // create edit button
	async createEditButton() {
		if (!this.editButton) {
			const noteSplit = await this.waitForElement(`#center-pane .note-split[data-ntx-id="${this.noteContext?.ntxId}"]`);
			const buttonContainer = await this.waitForElement(['.note-actions-custom', '.ribbon-button-container'], parent = noteSplit);

			this.editButton = Object.assign(document.createElement('button'), {
				className: 'drawio-edit icon-action bx bx-edit',
				title: 'Open ABC Editor',
				onclick: async () => {
					// Prevent repeated clicks within 1 second
					if (this.editButton.disabled) return;
					this.editButton.disabled = true;

					try {
						const hasDrawioEditor =
							this.drawioIframe && document.body.contains(this.drawioIframe);

						if (hasDrawioEditor) {
							this.removeDrawioEditor();
						} else {
							await this.createDrawioEditor();
						}
					} finally {
						setTimeout(() => {
							this.editButton.disabled = false;
						}, 1000);
					}
				}
			});

			buttonContainer?.prepend(this.editButton);
		}
	}

    // remove edit button
	removeEditButton() {
		clearInterval(this.waitForElementTimer);
		this.editButton?.remove();
		this.editButton = undefined;
	}

    // update edit button based on presence of drawio editor
	updateEditButtonState() {
		if (!this.editButton) return;
		const hasDrawioEditor = !!this.drawioIframe && document.body.contains(this.drawioIframe);
		this.editButton.classList.toggle('bx-edit', !hasDrawioEditor);
		this.editButton.classList.toggle('bx-window-close', hasDrawioEditor);
		this.editButton.title = hasDrawioEditor ? 'Close Draw.io Editor' : 'Open Draw.io Editor';
	}

    // create drawio editor
	async createDrawioEditor() {

        // always save revision before editing (if configured)
		if (drawioConfig.saveRevision) {
			api.triggerCommand("forceSaveRevision");
		}

        // create div element
		this.drawioIframe = Object.assign(document.createElement('div'), {
			className: 'drawio-iframe',
		});

        // the entire html of the editor
        this.drawioIframe.innerHTML = '<div class="flex"><div id="overlay"><pre><code id="abc">%%text loading...</code></pre><textarea style="display: block" id="invisibleText">%%text loading</textarea></div><div id="paper"></div></div><div id="savepanel"><div id="savediv"><button id="saveButton" type="button">Save</button></div><div id="warndiv"><b>Render warnings:</b><div id="warnings"></div></div></div>';

		(await this.waitForElement(`#center-pane .note-split[data-ntx-id="${this.noteContext?.ntxId}"] .scrolling-container`))?.appendChild(this.drawioIframe);

        // call abcjs editor
        abcjs_editor.main();

		clearInterval(this.drawioCheckTimer);
		this.drawioCheckTimer = setInterval(() => {
			if (!this.drawioIframe?.isConnected) {
				this.removeDrawioEditor();
			}
		}, 5000);
		this.updateEditButtonState();
	}

    // remove drawio editor
	removeDrawioEditor() {
		clearInterval(this.drawioCheckTimer);
		this.drawioCheckTimer = undefined;

		this.drawioIframe?.remove();
		this.drawioIframe = undefined;
		this.updateEditButtonState();
	}

    // remove drawio button & editor when switching notes
	async noteSwitched() {
		if (this.note?.mime !== "image/svg+xml") {
			this.removeEditButton();
		}

		this.removeDrawioEditor();
		await this.refresh();
	}

    // note mime changed (toggle editor & button)
	async noteTypeMimeChangedEvent({ noteId }) {
		if (this.isNote(noteId)) {
			if (this.isEnabled() && !this.editButton) {
				this.noteTypeChangeTime = Date.now();
				await this.refresh();
			} else if (!this.isEnabled() && this.editButton) {
				this.removeEditButton();
				this.removeDrawioEditor();
			}
		}
	}

    // event handler - any entity change
	async entitiesReloadedEvent({ loadResults }) {
		if (this.noteId && loadResults.isNoteContentReloaded(this.noteId)) {
			// Automatically sync the Draw.io editor when editing the same note
			if (!this.blockMerge) {
				const content = (await this.note.getBlob()).content;
			} else {
				this.blockMerge = undefined;
			}
		}
	}

    // idek
	waitForElement(selectors, parent = document, maxAttempts = 25, interval = 200) {
		selectors = Array.isArray(selectors) ? selectors : [selectors];
		return new Promise((resolve, reject) => {
			let attempts = 0;
			clearInterval(this.waitForElementTimer);
			this.waitForElementTimer = setInterval(() => {
				attempts++;
				for (const selector of selectors) {
					const element = parent?.querySelector(selector);
					if (element) {
						clearInterval(this.waitForElementTimer);
						resolve(element);
						return;
					}
				}
				if (attempts >= maxAttempts) {
					clearInterval(this.waitForElementTimer);
					resolve(null);
				}
			}, interval);
		});
	}
}

// remove drawio iframe class before unloading
window.onbeforeunload = () => {
	document.querySelectorAll('.drawio-iframe').forEach(el => el.remove());
};
