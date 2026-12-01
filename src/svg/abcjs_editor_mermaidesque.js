/* ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
abcjs editor code adapted to load with widget
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ */

async function main(colour){
  // import libraries
  const abcjs = require('abcjs_basic.js');
  const hljs = require('highlight.min.js');
  const hljsAbc = require('hljs_abc');

  let mainTextColour = getComputedStyle(document.documentElement).getPropertyValue('--main-text-color');

  // global variables
  const saveButton = document.getElementById("saveButton");
  const textArea = document.getElementById("abc");			// highlightjs div
  const invText = document.getElementById("invisibleText");	// textarea
  const saveFile = await getAbcSave();

  // main statements
  await textareaFromFile(saveFile, invText);
  saveButton.addEventListener("click", function(){
      clickSave(undefined,saveFile,invText)
  });

  // to loophole over contenteditable div vs textarea-abcjs editor
  textArea.innerHTML = invText.value;
  invText.addEventListener("input", function(){
      textArea.innerHTML = invText.value;
  });
  invText.addEventListener("scroll", function(){
      $('#abc').scrollTop($('#invisibleText').scrollTop());
  });

  // use abcjs's Editor
  const editor = new abcjs.Editor("invisibleText", {
      canvas_id: "paper", 
      warnings_id:"warnings",
      abcjsParams: {
          responsive: 'resize',
          foregroundColor: mainTextColour,    // change this to desired colour
      }
  });
  editor.fireChanged();

  // use highlight.js & hljs-abc
  hljs.registerLanguage("abc", hljsAbc.main);
  hljs.highlightAll();

  // redoing highlighting when content is edited
  invText.addEventListener("input", function(){
      console.log("Text edited - highlighting all...");
      textArea.removeAttribute('data-highlighted');
      hljs.highlightAll();
  });
}

module.exports.main = main;

/*~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ 
Event handler for clicking save button
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ */
async function clickSave(event, saveFile, invText){
    // set savefile content
    await api.runOnBackend((noteId, content) => api.getNote(noteId).setContent(content), [saveFile.noteId, invText.value]);

    // set svg
    const canvas = document.getElementById("paper");
    // svg doesn't display in trilium without this
    canvas.getElementsByTagName("svg")[0].setAttribute("xmlns","http://www.w3.org/2000/svg");
    await api.runOnBackend((noteId, content) => api.getNote(noteId).setContent(content), [api.getActiveContextNote().noteId, canvas.innerHTML]);
}

/* ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
Set textarea value from save file content
Only for initial load 
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~*/
async function textareaFromFile(saveFile, invText){
    // get file content
    const saveData = await api.runOnBackend((id) => api.getNote(id).getContent(), [saveFile.noteId]);

    // display content in textarea
    invText.value = saveData;
}

/* ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
Get save file from search
Returns: FNote
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ */
async function getAbcSave(){
    // search for save file
    const searchString = "#abcSave AND note.parents.noteId = '" + api.getActiveContextNote().noteId + "'";

    return api.searchForNote(searchString);
}
