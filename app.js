
const STORAGE_KEY = "familyTree.data.v1";
const CURRENT_PERSON_KEY = "familyTree.currentPerson.v1";
const PATH_KEY = "familyTree.path.v1";

// ----------------------------------------
// データ
// ----------------------------------------

function createEmptyData() {
    return {
        people: {},
        relationships: {
            spouses: [],
            biologicalParents: [],
            adoptiveParents: []
        }
    };
}

function loadData() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (!saved) return createEmptyData();

        const data = JSON.parse(saved);

        return {
            people: data.people || {},
            relationships: {
                spouses: data.relationships?.spouses || [],
                biologicalParents: data.relationships?.biologicalParents || [],
                adoptiveParents: data.relationships?.adoptiveParents || []
            }
        };
    } catch {
        return createEmptyData();
    }
}

let appData = loadData();
let currentPersonId = localStorage.getItem(CURRENT_PERSON_KEY);
let relationPath = loadPath();

function saveData() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
}

function loadPath() {
    try {
        return JSON.parse(localStorage.getItem(PATH_KEY)) || [];
    } catch {
        return [];
    }
}

function savePath() {
    localStorage.setItem(PATH_KEY, JSON.stringify(relationPath));
}

function createId() {
    return crypto.randomUUID();
}

function createPerson(name, gender, birthDate, birthplace, memo) {
    const id = createId();

    appData.people[id] = {
        id,
        name,
        gender,
        birthDate,
        birthplace,
        memo
    };

    saveData();
    return id;
}

// ----------------------------------------
// HTML表示用
// ----------------------------------------

const personCard = document.getElementById("personCard");
const editor = document.getElementById("editor");
const breadcrumb = document.getElementById("breadcrumb");
const searchInput = document.getElementById("searchInput");
const searchResults = document.getElementById("searchResults");
const homeButton = document.getElementById("homeButton");

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function getPerson(id) {
    return appData.people[id];
}

function getPersonName(id) {
    return getPerson(id)?.name || "不明";
}

function getAllPeople() {
    return Object.values(appData.people)
        .sort((a, b) => a.name.localeCompare(b.name, "ja"));
}

function personButton(id, label = null) {
    return `<button type="button" class="person-link" data-person="${id}">
        ${escapeHtml(label || getPersonName(id))}
    </button>`;
}

function makeOptions(selectedId = "") {
    return getAllPeople().map(person => `
        <option value="${person.id}" ${person.id === selectedId ? "selected" : ""}>
            ${escapeHtml(person.name)}
        </option>
    `).join("");
}

// ----------------------------------------
// 関係性の取得
// ----------------------------------------

function getSpouseId(personId) {
    const relation = appData.relationships.spouses.find(item =>
        item.person1Id === personId || item.person2Id === personId
    );

    if (!relation) return null;

    return relation.person1Id === personId
        ? relation.person2Id
        : relation.person1Id;
}

function getParents(personId, type) {
    return appData.relationships[type]
        .filter(item => item.childId === personId)
        .map(item => item.parentId);
}

function getChildren(personId, type) {
    return appData.relationships[type]
        .filter(item => item.parentId === personId)
        .map(item => item.childId);
}

function getAllParents(personId) {
    return [
        ...getParents(personId, "biologicalParents").map(id => ({
            id,
            type: "biologicalParents"
        })),
        ...getParents(personId, "adoptiveParents").map(id => ({
            id,
            type: "adoptiveParents"
        }))
    ];
}

function getAllChildren(personId) {
    return [
        ...getChildren(personId, "biologicalParents").map(id => ({
            id,
            type: "biologicalParents"
        })),
        ...getChildren(personId, "adoptiveParents").map(id => ({
            id,
            type: "adoptiveParents"
        }))
    ];
}

// ----------------------------------------
// 関係性の登録・解除
// ----------------------------------------

function addSpouse(person1Id, person2Id) {
    appData.relationships.spouses =
        appData.relationships.spouses.filter(item =>
            item.person1Id !== person1Id &&
            item.person2Id !== person1Id &&
            item.person1Id !== person2Id &&
            item.person2Id !== person2Id
        );

    appData.relationships.spouses.push({
        person1Id,
        person2Id
    });

    saveData();
}

function removeSpouse(personId) {
    appData.relationships.spouses =
        appData.relationships.spouses.filter(item =>
            item.person1Id !== personId &&
            item.person2Id !== personId
        );

    saveData();
}

function addParent(parentId, childId, type, includeSpouse = true) {
    const relation = {
        parentId,
        childId
    };

    const list = appData.relationships[type];

    if (!list.some(item =>
        item.parentId === parentId && item.childId === childId
    )) {
        list.push(relation);
    }

    if (includeSpouse) {
        const spouseId = getSpouseId(parentId);

        if (spouseId) {
            const spouseRelation = {
                parentId: spouseId,
                childId
            };

            if (!list.some(item =>
                item.parentId === spouseId && item.childId === childId
            )) {
                list.push(spouseRelation);
            }
        }
    }

    saveData();
}


function syncSpouseChildren(spouseId, personId, includeAdopted) {
    // 相手の実子は、自分の実子として登録
    const biologicalChildren = getChildren(
        spouseId,
        "biologicalParents"
    );

    biologicalChildren.forEach(childId => {
        addParent(
            personId,
            childId,
            "biologicalParents",
            false
        );
    });

    // チェックありなら、相手の養子も自分の養子として登録
    if (includeAdopted) {
        const adoptedChildren = getChildren(
            spouseId,
            "adoptiveParents"
        );

        adoptedChildren.forEach(childId => {
            addParent(
                personId,
                childId,
                "adoptiveParents",
                false
            );
        });
    }
}



function removeAdoptiveParent(parentId, childId) {
    appData.relationships.adoptiveParents =
        appData.relationships.adoptiveParents.filter(item =>
            !(item.parentId === parentId && item.childId === childId)
        );

    saveData();
}

// ----------------------------------------
// パンくず
// ----------------------------------------

function renderBreadcrumb() {
    breadcrumb.innerHTML = `
        <button type="button" data-home>人物一覧</button>
        ${relationPath.map(id => `
            <span> ＞ </span>
            ${personButton(id)}
        `).join("")}
    `;
}

// ----------------------------------------
// 人物一覧
// ----------------------------------------

function showHome() {
    currentPersonId = null;
    relationPath = [];

    localStorage.removeItem(CURRENT_PERSON_KEY);
    savePath();

    renderBreadcrumb();

    editor.hidden = true;

    const people = getAllPeople();

    personCard.innerHTML = `
        <h2>人物一覧</h2>
        <button type="button" id="newPersonButton">＋ 人物を登録</button>
        <div class="people-list">
            ${people.length
                ? people.map(person => `
                    <div class="person-item">
                        ${personButton(person.id)}
                        <span>${escapeHtml(person.birthplace)}</span>
                    </div>
                `).join("")
                : "<p>登録された人物はいません。</p>"
            }
        </div>
    `;

    document.getElementById("newPersonButton")
        .addEventListener("click", showNewPersonForm);
}

// ----------------------------------------
// 人物詳細
// ----------------------------------------

function showPerson(personId, addToPath = true) {
    const person = getPerson(personId);
    if (!person) return showHome();

    currentPersonId = personId;
    localStorage.setItem(CURRENT_PERSON_KEY, personId);

    if (addToPath) {
        const index = relationPath.indexOf(personId);

        if (index >= 0) {
            relationPath = relationPath.slice(0, index + 1);
        } else {
            relationPath.push(personId);
        }
    }

    savePath();
    renderBreadcrumb();

    editor.hidden = true;

    const spouseId = getSpouseId(personId);
    const parents = getAllParents(personId);
    const children = getAllChildren(personId);

    personCard.innerHTML = `
        <h2>${escapeHtml(person.name)}</h2>

        <p>性別：${escapeHtml(person.gender || "未設定")}</p>
        <p>生年月日：${escapeHtml(person.birthDate || "未設定")}</p>
        <p>出生地：${escapeHtml(person.birthplace || "未設定")}</p>
        <p>メモ：${escapeHtml(person.memo || "")}</p>

        <h3>配偶者</h3>
        ${spouseId ? personButton(spouseId) : "<p>未登録</p>"}
        ${spouseId ? `
            <button type="button" data-divorce="${personId}">
                配偶者関係を解除
            </button>
        ` : ""}

        <h3>親</h3>
        ${renderRelationList(parents)}

        <h3>子</h3>
        ${renderRelationList(children)}

        <div class="person-actions">
            <button type="button" id="editPersonButton">編集</button>
            <button type="button" id="deletePersonButton">削除</button>
        </div>
    `;

    document.getElementById("editPersonButton")
        .addEventListener("click", showEditForm);

    document.getElementById("deletePersonButton")
        .addEventListener("click", showDeleteForm);
}

function renderRelationList(relations) {
    if (!relations.length) return "<p>未登録</p>";

    return relations.map(relation => `
        <div class="relation-item">
            ${personButton(relation.id)}
            <span>
                ${relation.type === "biologicalParents" ? "実親子" : "養親子"}
            </span>
            ${relation.type === "adoptiveParents" ? `
                <button type="button"
                    data-remove-adoption="${relation.id}"
                    data-current="${currentPersonId}">
                    養親子関係を解除
                </button>
            ` : ""}
        </div>
    `).join("");
}

// ----------------------------------------
// 人物登録
// ----------------------------------------

function showNewPersonForm() {
    editor.hidden = false;

    editor.innerHTML = `
        <h2>人物登録</h2>

        <form id="personForm">
            <label>名前
                <input name="name" required>
            </label>

            <label>性別
                <select name="gender">
                    <option value="">未設定</option>
                    <option value="男性">男性</option>
                    <option value="女性">女性</option>
                    <option value="その他">その他</option>
                </select>
            </label>

            <label>生年月日
                <input name="birthDate" type="date">
            </label>

            <label>出生地
                <input name="birthplace">
            </label>

            <label>メモ
                <textarea name="memo"></textarea>
            </label>

            <button type="submit">登録</button>
            <button type="button" id="cancelEditButton">キャンセル</button>
        </form>
    `;

    document.getElementById("personForm")
        .addEventListener("submit", event => {
            event.preventDefault();

            const form = new FormData(event.target);

            const id = createPerson(
                form.get("name"),
                form.get("gender"),
                form.get("birthDate"),
                form.get("birthplace"),
                form.get("memo")
            );

            showPerson(id);
        });

    document.getElementById("cancelEditButton")
        .addEventListener("click", () => {
            editor.hidden = true;
        });
}

// ----------------------------------------
// 人物編集・関係性編集
// ----------------------------------------

function showEditForm() {
    const person = getPerson(currentPersonId);
    if (!person) return;

    const personId = person.id;
    const spouseId = getSpouseId(personId);

    editor.hidden = false;

    editor.innerHTML = `
        <h2>人物編集</h2>

        <form id="personForm">
            <label>名前
                <input name="name" value="${escapeHtml(person.name)}" required>
            </label>

            <label>性別
                <select name="gender">
                    <option value="" ${!person.gender ? "selected" : ""}>未設定</option>
                    <option value="男性" ${person.gender === "男性" ? "selected" : ""}>男性</option>
                    <option value="女性" ${person.gender === "女性" ? "selected" : ""}>女性</option>
                    <option value="その他" ${person.gender === "その他" ? "selected" : ""}>その他</option>
                </select>
            </label>

            <label>生年月日
                <input name="birthDate" type="date" value="${escapeHtml(person.birthDate)}">
            </label>

            <label>出生地
                <input name="birthplace" value="${escapeHtml(person.birthplace)}">
            </label>

            <label>メモ
                <textarea name="memo">${escapeHtml(person.memo)}</textarea>
            </label>

            <button type="submit">人物情報を保存</button>
        </form>

        <hr>


<h3>配偶者</h3>

<form id="spouseForm">
    <select name="spouseId">
        <option value="">配偶者なし</option>
        ${makeOptions(spouseId)}
    </select>

    <label>
        <input type="checkbox" name="includeAdopted" checked>
        相手の養子も自分の養子として登録する
    </label>

    <button type="submit">配偶者を設定</button>
</form>


        <h3>親として登録</h3>

        <form id="parentForm">
            <select name="parentId">
                ${makeOptions()}
            </select>

            <select name="type">
                <option value="biologicalParents">実親子</option>
                <option value="adoptiveParents">養親子</option>
            </select>

            <label>
                <input type="checkbox" name="includeSpouse" checked>
                配偶者も${"".concat("親")}にする
            </label>

            <button type="submit">親を追加</button>
        </form>

        <h3>子として登録</h3>

        <form id="childForm">
            <select name="childId">
                ${makeOptions()}
            </select>

            <select name="type">
                <option value="biologicalParents">実親子</option>
                <option value="adoptiveParents">養親子</option>
            </select>

            <label>
                <input type="checkbox" name="includeSpouse" checked>
                配偶者も${"".concat("親")}にする
            </label>

            <button type="submit">子を追加</button>
        </form>

        <button type="button" id="finishEditButton">編集を終了</button>
    `;

    // 人物情報
    document.getElementById("personForm")
        .addEventListener("submit", event => {
            event.preventDefault();

            const form = new FormData(event.target);

            person.name = form.get("name");
            person.gender = form.get("gender");
            person.birthDate = form.get("birthDate");
            person.birthplace = form.get("birthplace");
            person.memo = form.get("memo");

            saveData();
            showPerson(personId, false);
        });

    // 配偶者
    document.getElementById("spouseForm")
        .addEventListener("submit", event => {
            event.preventDefault();

            const form = new FormData(event.target);
            const selectedId = form.get("spouseId");

            removeSpouse(personId);

            if (selectedId) {
                addSpouse(personId, selectedId);
            }

            showEditForm();
        });

    // 親を追加
    document.getElementById("parentForm")
        .addEventListener("submit", event => {
            event.preventDefault();

            const form = new FormData(event.target);

            addParent(
                form.get("parentId"),
                personId,
                form.get("type"),
                form.get("includeSpouse") === "on"
            );

            showEditForm();
        });

    // 子を追加
    document.getElementById("childForm")
        .addEventListener("submit", event => {
            event.preventDefault();

            const form = new FormData(event.target);

            addParent(
                personId,
                form.get("childId"),
                form.get("type"),
                form.get("includeSpouse") === "on"
            );

            showEditForm();
        });

    document.getElementById("finishEditButton")
        .addEventListener("click", () => showPerson(personId, false));
}

// ----------------------------------------
// 人物削除
// ----------------------------------------

function showDeleteForm() {
    editor.hidden = false;

    editor.innerHTML = `
        <h2>人物削除</h2>

        <p>${escapeHtml(getPersonName(currentPersonId))}を削除します。</p>

        <label>
            <input type="checkbox" id="deleteRelated" checked>
            関係者の情報も削除します
        </label>

        <div>
            <button type="button" id="confirmDeleteButton">削除する</button>
            <button type="button" id="cancelDeleteButton">キャンセル</button>
        </div>
    `;

    document.getElementById("confirmDeleteButton")
        .addEventListener("click", () => {
            const personId = currentPersonId;
            const deleteRelated =
                document.getElementById("deleteRelated").checked;

            const deleteIds = new Set([personId]);

            if (deleteRelated) {
                const spouseId = getSpouseId(personId);
                if (spouseId) deleteIds.add(spouseId);

                getAllParents(personId).forEach(item =>
                    deleteIds.add(item.id)
                );

                getAllChildren(personId).forEach(item =>
                    deleteIds.add(item.id)
                );
            }

            deleteIds.forEach(id => {
                delete appData.people[id];
            });

            for (const key of [
                "spouses",
                "biologicalParents",
                "adoptiveParents"
            ]) {
                appData.relationships[key] =
                    appData.relationships[key].filter(item =>
                        !deleteIds.has(item.person1Id) &&
                        !deleteIds.has(item.person2Id) &&
                        !deleteIds.has(item.parentId) &&
                        !deleteIds.has(item.childId)
                    );
            }

            saveData();
            showHome();
        });

    document.getElementById("cancelDeleteButton")
        .addEventListener("click", () => {
            editor.hidden = true;
        });
}

// ----------------------------------------
// 画面操作
// ----------------------------------------

document.addEventListener("click", event => {
    const personLink = event.target.closest("[data-person]");

    if (personLink) {
        showPerson(personLink.dataset.person);
        return;
    }

    if (event.target.closest("[data-home]")) {
        showHome();
        return;
    }

    const divorceButton = event.target.closest("[data-divorce]");

    if (divorceButton) {
        removeSpouse(divorceButton.dataset.divorce);
        showPerson(divorceButton.dataset.divorce, false);
        return;
    }

    const adoptionButton =
        event.target.closest("[data-remove-adoption]");

    if (adoptionButton) {
        const parentId = adoptionButton.dataset.removeAdoption;
        const childId = adoptionButton.dataset.current;

        removeAdoptiveParent(parentId, childId);
        showPerson(childId, false);
    }
});

homeButton.addEventListener("click", showHome);

// ----------------------------------------
// 検索
// ----------------------------------------

searchInput.addEventListener("input", () => {
    const keyword = searchInput.value.trim().toLowerCase();

    if (!keyword) {
        searchResults.innerHTML = "";
        return;
    }

    const results = getAllPeople().filter(person =>
        `${person.name} ${person.birthplace} ${person.memo}`
            .toLowerCase()
            .includes(keyword)
    );

    searchResults.innerHTML = results.length
        ? results.map(person => `
            <div class="search-result">
                ${personButton(person.id)}
                <span>${escapeHtml(person.birthplace)}</span>
            </div>
        `).join("")
        : "<p>該当する人物はいません。</p>";
});

// ----------------------------------------
// 起動
// ----------------------------------------

if (currentPersonId && getPerson(currentPersonId)) {
    showPerson(currentPersonId, false);
} else {
    showHome();
}
