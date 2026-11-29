const STORAGE_KEY = "familyTree.people.v3";
const CURRENT_PERSON_KEY = "familyTree.currentPerson.v3";
const PATH_KEY = "familyTree.relationPath.v3";

const people = loadPeople();
let currentPersonId = localStorage.getItem(CURRENT_PERSON_KEY);
let relationPath = loadRelationPath();
const personCard = document.getElementById("personCard");
const editor = document.getElementById("editor");
const breadcrumb = document.getElementById("breadcrumb");
const searchInput = document.getElementById("searchInput");
const searchResults = document.getElementById("searchResults");

function loadPeople() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; }
    catch { return {}; }
}
function loadRelationPath() {
    try { return (JSON.parse(localStorage.getItem(PATH_KEY)) || []).filter(item => item?.personId); }
    catch { return []; }
}
function saveData() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(people));
    localStorage.setItem(PATH_KEY, JSON.stringify(relationPath));
    if (currentPersonId) localStorage.setItem(CURRENT_PERSON_KEY, currentPersonId);
    else localStorage.removeItem(CURRENT_PERSON_KEY);
}
function createId() { return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`; }
function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}
function genderLabel(gender) { return gender === "male" ? "男" : "女"; }
function birthDateLabel(value) {
    if (!value) return "";
    const [year, month, day] = value.split("-");
    return `${year}年${Number(month)}月${Number(day)}日`;
}
function getPersonName(id) { return people[id]?.name || "未登録"; }
function getParentId(person, role) { return (person.relationships || []).find(item => item.role === role)?.personId || ""; }
function getChildren(parentId) {
    return Object.entries(people).filter(([, person]) => (person.relationships || []).some(item => item.personId === parentId)).map(([id, person]) => ({ id, person }));
}
function setRelationship(childId, role, parentId) {
    const child = people[childId];
    if (!child) return;
    child.relationships = (child.relationships || []).filter(item => item.role !== role && (!parentId || item.personId !== parentId));
    if (parentId) child.relationships.push({ personId: parentId, role });
}
function showStartPage() {
    currentPersonId = null;
    relationPath = [];
    saveData();
    editor.hidden = true;
    breadcrumb.replaceChildren();
    personCard.replaceChildren();
    personCard.appendChild(el("h2", "", "人物一覧"));
    const addButton = el("button", "", "人物を登録");
    addButton.addEventListener("click", showPersonForm);
    personCard.appendChild(addButton);
    const entries = Object.entries(people).sort((a, b) => a[1].name.localeCompare(b[1].name, "ja"));
    if (!entries.length) { personCard.appendChild(el("p", "empty", "人物はまだ登録されていません。")); return; }
    const section = el("div", "section");
    section.appendChild(el("h3", "", `登録済み人物（${entries.length}人）`));
    const list = el("div", "person-list");
    entries.forEach(([id, person]) => {
        const button = el("button", "person-link");
        button.append(el("span", "", person.name), el("small", "", `${genderLabel(person.gender)}${person.birthDate ? ` ・ ${birthDateLabel(person.birthDate)}` : ""}`));
        button.addEventListener("click", () => showPerson(id, "一覧"));
        list.appendChild(button);
    });
    section.appendChild(list);
    personCard.appendChild(section);
}
function showPerson(id, relation) {
    if (!people[id]) { showStartPage(); return; }
    currentPersonId = id;
    const index = relationPath.findIndex(item => item.personId === id);
    if (index >= 0) relationPath = relationPath.slice(0, index + 1);
    else relationPath.push({ personId: id, relation: relation || "移動" });
    if (!relationPath.length) relationPath = [{ personId: id, relation: "開始" }];
    saveData();
    editor.hidden = true;
    renderBreadcrumb();
    renderPersonCard(id);
}
function renderBreadcrumb() {
    breadcrumb.replaceChildren();
    const home = el("button", "", "一覧");
    home.addEventListener("click", showStartPage);
    breadcrumb.appendChild(home);
    relationPath.forEach((item, index) => {
        breadcrumb.appendChild(el("span", "", "›"));
        const button = el("button", "", getPersonName(item.personId));
        button.disabled = index === relationPath.length - 1;
        button.addEventListener("click", () => { relationPath = relationPath.slice(0, index + 1); showPerson(item.personId); });
        breadcrumb.appendChild(button);
    });
}
function renderPersonCard(id) {
    const person = people[id];
    personCard.replaceChildren();
    personCard.appendChild(el("h2", "", person.name));
    const details = [genderLabel(person.gender), person.birthDate ? `${birthDateLabel(person.birthDate)}生` : "", person.birthplace || ""].filter(Boolean);
    personCard.appendChild(el("p", "person-meta", details.join(" ・ ")));

    const parentSection = el("div", "section");
    parentSection.appendChild(el("h3", "", "父母"));
    parentSection.append(createRelationRow("父", getParentId(person, "Father"), id, "Father"), createRelationRow("母", getParentId(person, "Mother"), id, "Mother"));
    personCard.appendChild(parentSection);

    const spouseSection = el("div", "section");
    spouseSection.appendChild(el("h3", "", "配偶者"));
    const spouseId = person.spouseId && people[person.spouseId] ? person.spouseId : "";
    if (spouseId) {
        const spouseButton = el("button", "person-link");
        spouseButton.append(el("span", "", getPersonName(spouseId)), el("small", "", genderLabel(people[spouseId].gender)));
        spouseButton.addEventListener("click", () => showPerson(spouseId, "配偶者"));
        spouseSection.appendChild(spouseButton);
        const divorceButton = el("button", "danger-button", "配偶者関係を解除");
        divorceButton.style.marginTop = "8px";
        divorceButton.addEventListener("click", () => {
            if (!confirm(`${person.name} と ${getPersonName(spouseId)} の配偶者関係を解除しますか？`)) return;
            person.spouseId = null;
            if (people[spouseId]?.spouseId === id) people[spouseId].spouseId = null;
            saveData();
            renderPersonCard(id);
        });
        spouseSection.appendChild(divorceButton);
    } else {
        spouseSection.appendChild(el("p", "empty", "配偶者は登録されていません。"));
        const addSpouse = el("button", "secondary-button", "配偶者を登録");
        addSpouse.addEventListener("click", () => showSpouseForm(id));
        spouseSection.appendChild(addSpouse);
    }
    personCard.appendChild(spouseSection);

    const children = getChildren(id).sort((a, b) => a.person.name.localeCompare(b.person.name, "ja"));
    const childrenSection = el("div", "section");
    childrenSection.appendChild(el("h3", "", `子（${children.length}人）`));
    if (!children.length) childrenSection.appendChild(el("p", "empty", "子はまだ登録されていません。"));
    else {
        const list = el("div", "person-list");
        children.forEach(({ id: childId, person: child }) => {
            const button = el("button", "person-link");
            button.append(el("span", "", child.name), el("small", "", genderLabel(child.gender)));
            button.addEventListener("click", () => showPerson(childId, "子"));
            list.appendChild(button);
        });
        childrenSection.appendChild(list);
    }
    personCard.appendChild(childrenSection);
    const actions = el("div", "actions");
    const addChild = el("button", "", "子を登録");
    addChild.addEventListener("click", () => showChildForm(id));
    const edit = el("button", "secondary-button", "編集");
    edit.addEventListener("click", () => showEditForm(id));
    actions.append(addChild, edit);
    personCard.appendChild(actions);
}
function createRelationRow(label, relatedId, currentId, role) {
    const row = el("div", "person-list");
    if (relatedId && people[relatedId]) {
        const button = el("button", "person-link", `${label}：${getPersonName(relatedId)}`);
        button.addEventListener("click", () => showPerson(relatedId, label));
        row.appendChild(button);
    } else row.appendChild(el("p", "empty", `${label}：未登録`));
    const register = el("button", "secondary-button", relatedId ? `${label}を変更` : `${label}を登録`);
    register.addEventListener("click", () => showParentForm(currentId, role));
    row.appendChild(register);
    return row;
}
function showPersonForm() {
    showEditor("人物を登録", { name: "", birthplace: "", birthDate: "", gender: "" }, data => {
        const id = createId();
        people[id] = { id, name: data.name, birthplace: data.birthplace, birthDate: data.birthDate, gender: data.gender, relationships: [], spouseId: null };
        relationPath = [];
        saveData();
        showPerson(id, "登録");
    });
}
function showChildForm(parentId) {
    const parent = people[parentId];
    const role = parent.gender === "male" ? "Father" : "Mother";
    showEditor("子を登録", { name: "", birthplace: "", birthDate: "", gender: "" }, data => {
        const id = createId();
        people[id] = { id, name: data.name, birthplace: data.birthplace, birthDate: data.birthDate, gender: data.gender, relationships: [{ personId: parentId, role }], spouseId: null };
        saveData();
        showPerson(id, "子");
    });
}
function showParentForm(childId, role) {
    const gender = role === "Father" ? "male" : "female";
    const label = role === "Father" ? "父" : "母";
    showEditor(`${label}を登録`, { name: "", birthplace: "", birthDate: "", gender }, data => {
        const id = createId();
        people[id] = { id, name: data.name, birthplace: data.birthplace, birthDate: data.birthDate, gender, relationships: [], spouseId: null };
        setRelationship(childId, role, id);
        saveData();
        showPerson(id, label);
    }, gender);
}
function showEditForm(id) {
    const person = people[id];
    showEditor("人物を編集", person, data => {
        const fatherId = editor.querySelector("#fatherSelect").value;
        const motherId = editor.querySelector("#motherSelect").value;
        if (fatherId === id || motherId === id || (fatherId && fatherId === motherId)) { alert("父母に同じ人物、または本人を指定することはできません。"); return; }
        const oldRole = person.gender === "male" ? "Father" : "Mother";
        const newRole = data.gender === "male" ? "Father" : "Mother";
        person.name = data.name;
        person.birthplace = data.birthplace;
        person.birthDate = data.birthDate;
        person.gender = data.gender;
        if (oldRole !== newRole) Object.values(people).forEach(child => (child.relationships || []).forEach(item => { if (item.personId === id && item.role === oldRole) item.role = newRole; }));
        setRelationship(id, "Father", fatherId);
        setRelationship(id, "Mother", motherId);
        saveData();
        showPerson(id, "編集");
    }, null, id);
}
function showSpouseForm(id) {
    const available = Object.entries(people).filter(([otherId, person]) => otherId !== id && !person.spouseId).sort((a, b) => a[1].name.localeCompare(b[1].name, "ja"));
    editor.replaceChildren();
    editor.hidden = false;
    editor.appendChild(el("h2", "", "配偶者を登録"));
    const modeField = el("div", "field");
    modeField.appendChild(el("label", "", "登録方法"));
    const modes = el("div", "radio-options");
    modes.append(createRadio("spouseMode", "existing", "登録済み人物", true), createRadio("spouseMode", "new", "新しい人物", false));
    modeField.appendChild(modes);
    editor.appendChild(modeField);

    const existingArea = el("div", "field");
    existingArea.id = "existingSpouseArea";
    existingArea.appendChild(el("label", "", "配偶者にする人物"));
    const select = el("select");
    select.id = "existingSpouse";
    const empty = el("option", "", "選択してください"); empty.value = ""; select.appendChild(empty);
    available.forEach(([otherId, person]) => { const option = el("option", "", `${person.name}（${genderLabel(person.gender)}）`); option.value = otherId; select.appendChild(option); });
    existingArea.appendChild(select);
    if (!available.length) existingArea.appendChild(el("p", "notice", "登録済みの未婚人物はいません。"));
    editor.appendChild(existingArea);

    const newArea = el("div", "form-grid two-columns");
    newArea.id = "newSpouseArea"; newArea.hidden = true;
    addInputField(newArea, "名前", "spouseName", "", "text", true);
    addInputField(newArea, "出生地", "spouseBirthplace", "", "text", false);
    addInputField(newArea, "生年月日", "spouseBirthDate", "", "date", false);
    const genderField = el("div", "field"); genderField.appendChild(el("label", "", "性別"));
    const genderOptions = el("div", "radio-options");
    genderOptions.append(createRadio("newSpouseGender", "male", "男", true), createRadio("newSpouseGender", "female", "女", false));
    genderField.appendChild(genderOptions); newArea.appendChild(genderField); editor.appendChild(newArea);
    editor.querySelectorAll('input[name="spouseMode"]').forEach(input => input.addEventListener("change", () => {
        const isNew = input.checked && input.value === "new";
        existingArea.hidden = isNew; newArea.hidden = !isNew;
    }));

    const actions = el("div", "form-actions");
    const save = el("button", "", "登録");
    save.type = "button";
    save.addEventListener("click", () => {
        const mode = editor.querySelector('input[name="spouseMode"]:checked').value;
        let spouseId = select.value;
        if (mode === "new") {
            const name = editor.querySelector("#spouseName").value.trim();
            if (!name) { alert("名前を入力してください。"); return; }
            spouseId = createId();
            people[spouseId] = { id: spouseId, name, birthplace: editor.querySelector("#spouseBirthplace").value.trim(), birthDate: editor.querySelector("#spouseBirthDate").value, gender: editor.querySelector('input[name="newSpouseGender"]:checked').value, relationships: [], spouseId: null };
        } else if (!spouseId) { alert("配偶者にする人物を選択してください。"); return; }
        if (!linkSpouses(id, spouseId)) { if (mode === "new") delete people[spouseId]; return; }
        saveData(); showPerson(id, "配偶者登録");
    });
    actions.appendChild(save);
    const cancel = el("button", "secondary-button", "キャンセル");
    cancel.type = "button"; cancel.addEventListener("click", () => { editor.hidden = true; renderPersonCard(id); });
    actions.appendChild(cancel); editor.appendChild(actions);
    editor.scrollIntoView({ behavior: "smooth", block: "start" });
}
function linkSpouses(firstId, secondId) {
    if (!people[firstId] || !people[secondId] || firstId === secondId) { alert("配偶者を登録できません。"); return false; }
    if (people[firstId].spouseId || people[secondId].spouseId) { alert("すでに配偶者が登録されています。先に配偶者関係を解除してください。"); return false; }
    people[firstId].spouseId = secondId; people[secondId].spouseId = firstId; return true;
}
function createRadio(name, value, label, checked) {
    const wrapper = el("label", "radio-option");
    const input = el("input"); input.type = "radio"; input.name = name; input.value = value; input.checked = checked;
    wrapper.append(input, document.createTextNode(label)); return wrapper;
}
function showEditor(title, initial, onSave, fixedGender, editId) {
    editor.replaceChildren(); editor.hidden = false; editor.appendChild(el("h2", "", title));
    const form = el("form", "form-grid two-columns");
    form.addEventListener("submit", event => {
        event.preventDefault();
        const name = form.querySelector("#personName").value.trim();
        const gender = form.querySelector('input[name="gender"]:checked')?.value;
        if (!name) { alert("名前を入力してください。"); return; }
        if (!gender) { alert("性別を選択してください。"); return; }
        onSave({ name, birthplace: form.querySelector("#birthplace").value.trim(), birthDate: form.querySelector("#birthDate").value, gender });
    });
    addInputField(form, "名前", "personName", initial.name || "", "text", true);
    addInputField(form, "出生地", "birthplace", initial.birthplace || "", "text", false);
    addInputField(form, "生年月日", "birthDate", initial.birthDate || "", "date", false);
    const genderField = el("div", "field"); genderField.appendChild(el("label", "", "性別"));
    const options = el("div", "radio-options");
    options.append(createRadio("gender", "male", "男", initial.gender === "male"), createRadio("gender", "female", "女", initial.gender === "female"));
    if (fixedGender) options.querySelectorAll("input").forEach(input => input.disabled = true);
    genderField.appendChild(options); form.appendChild(genderField);
    if (editId) {
        const fatherField = el("div", "field"); fatherField.appendChild(el("label", "", "父")); fatherField.appendChild(createParentSelect("fatherSelect", editId, "Father")); form.appendChild(fatherField);
        const motherField = el("div", "field"); motherField.appendChild(el("label", "", "母")); motherField.appendChild(createParentSelect("motherSelect", editId, "Mother")); form.appendChild(motherField);
        form.appendChild(el("p", "notice", "親を未登録にする場合は「未登録」を選択してください。"));
    }
    const actions = el("div", "form-actions");
    const save = el("button", "", "保存"); save.type = "submit"; actions.appendChild(save);
    const cancel = el("button", "secondary-button", "キャンセル"); cancel.type = "button";
    cancel.addEventListener("click", () => { editor.hidden = true; if (currentPersonId && people[currentPersonId]) renderPersonCard(currentPersonId); else showStartPage(); });
    actions.appendChild(cancel); form.appendChild(actions); editor.appendChild(form);
    editor.scrollIntoView({ behavior: "smooth", block: "start" });
}
function addInputField(form, label, id, value, type, required) {
    const field = el("div", "field"); field.appendChild(el("label", "", label));
    const input = el("input"); input.id = id; input.type = type; input.value = value; input.required = required;
    field.appendChild(input); form.appendChild(field);
}
function createParentSelect(selectId, currentId, role) {
    const select = el("select"); select.id = selectId;
    const empty = el("option", "", "未登録"); empty.value = ""; select.appendChild(empty);
    const gender = role === "Father" ? "male" : "female";
    Object.entries(people).filter(([id, person]) => id !== currentId && person.gender === gender).sort((a, b) => a[1].name.localeCompare(b[1].name, "ja")).forEach(([id, person]) => {
        const option = el("option", "", person.name); option.value = id; select.appendChild(option);
    });
    select.value = getParentId(people[currentId], role); return select;
}
function renderSearchResults(query) {
    searchResults.replaceChildren(); const text = query.trim().toLocaleLowerCase("ja"); if (!text) return;
    const matches = Object.entries(people).filter(([, person]) => person.name.toLocaleLowerCase("ja").includes(text) || (person.birthplace || "").toLocaleLowerCase("ja").includes(text)).sort((a, b) => a[1].name.localeCompare(b[1].name, "ja")).slice(0, 30);
    if (!matches.length) { searchResults.appendChild(el("p", "empty", "該当する人物はいません。")); return; }
    matches.forEach(([id, person]) => {
        const button = el("button", "search-result");
        button.append(el("span", "", person.name), el("small", "", `${genderLabel(person.gender)}${person.birthDate ? ` ・ ${birthDateLabel(person.birthDate)}` : ""}`));
        button.addEventListener("click", () => { searchInput.value = ""; searchResults.replaceChildren(); showPerson(id, "検索"); });
        searchResults.appendChild(button);
    });
}
document.getElementById("homeButton").addEventListener("click", showStartPage);
searchInput.addEventListener("input", () => renderSearchResults(searchInput.value));
if (currentPersonId && people[currentPersonId]) {
    relationPath = relationPath.filter(item => people[item.personId]);
    if (!relationPath.some(item => item.personId === currentPersonId)) relationPath = [{ personId: currentPersonId, relation: "再開" }];
    showPerson(currentPersonId);
} else showStartPage();
