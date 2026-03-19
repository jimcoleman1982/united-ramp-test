(function () {
  "use strict";

  // ---- Login ----
  var loginScreen = document.getElementById("loginScreen");
  var appEl = document.getElementById("app");
  var passwordInput = document.getElementById("passwordInput");
  var loginBtn = document.getElementById("loginBtn");
  var loginError = document.getElementById("loginError");

  var storedPassword = localStorage.getItem("ua_ramp_pw");

  // If password is stored, skip login
  if (storedPassword) {
    showApp();
  }

  loginBtn.addEventListener("click", function () {
    attemptLogin();
  });

  passwordInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter") attemptLogin();
  });

  function attemptLogin() {
    var pw = passwordInput.value.trim();
    if (!pw) return;

    // Verify password by making a test request
    loginBtn.textContent = "...";
    loginBtn.disabled = true;

    fetch("/api/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: "test", password: pw }),
    })
      .then(function (res) {
        if (res.status === 401) {
          loginError.hidden = false;
          loginBtn.textContent = "Enter";
          loginBtn.disabled = false;
          passwordInput.value = "";
          passwordInput.focus();
        } else {
          localStorage.setItem("ua_ramp_pw", pw);
          showApp();
        }
      })
      .catch(function () {
        loginError.textContent = "Connection error. Try again.";
        loginError.hidden = false;
        loginBtn.textContent = "Enter";
        loginBtn.disabled = false;
      });
  }

  function showApp() {
    loginScreen.hidden = true;
    appEl.hidden = false;
    initChat();
  }

  // ---- Chat app ----
  function initChat() {
    var chatArea = document.getElementById("chatArea");
    var messages = document.getElementById("messages");
    var welcome = document.getElementById("welcome");
    var typingIndicator = document.getElementById("typingIndicator");
    var input = document.getElementById("questionInput");
    var sendBtn = document.getElementById("sendBtn");
    var chips = document.querySelectorAll(".chip");

    var isLoading = false;

    function getPassword() {
      return localStorage.getItem("ua_ramp_pw") || "";
    }

    // ---- Auto-resize textarea ----
    input.addEventListener("input", function () {
      this.style.height = "auto";
      this.style.height = Math.min(this.scrollHeight, 100) + "px";
      sendBtn.disabled = this.value.trim().length === 0;
    });

    // ---- Send on Enter (shift+enter for newline) ----
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        if (!isLoading && this.value.trim()) {
          sendQuestion(this.value.trim());
        }
      }
    });

    // ---- Send button click ----
    sendBtn.addEventListener("click", function () {
      if (!isLoading && input.value.trim()) {
        sendQuestion(input.value.trim());
      }
    });

    // ---- Chip clicks ----
    chips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        var question = this.getAttribute("data-question");
        if (!isLoading && question) {
          sendQuestion(question);
        }
      });
    });

    // ---- Core: send question ----
    function sendQuestion(question) {
      if (isLoading) return;

      if (welcome) {
        welcome.style.display = "none";
      }

      addMessage(question, "user");

      input.value = "";
      input.style.height = "auto";
      sendBtn.disabled = true;

      isLoading = true;
      typingIndicator.hidden = false;
      scrollToBottom();

      fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: question, password: getPassword() }),
      })
        .then(function (res) {
          if (res.status === 401) {
            localStorage.removeItem("ua_ramp_pw");
            location.reload();
            return;
          }
          if (!res.ok) throw new Error("Request failed");
          return res.json();
        })
        .then(function (data) {
          if (!data) return;
          typingIndicator.hidden = true;
          isLoading = false;

          if (data.error) {
            addMessage(data.error, "error");
          } else {
            addMessage(data.answer, "assistant");
          }
        })
        .catch(function () {
          typingIndicator.hidden = true;
          isLoading = false;
          addMessage(
            "Something went wrong. Please check your connection and try again.",
            "error"
          );
        });
    }

    // ---- Add message to chat ----
    function addMessage(text, type) {
      var wrapper = document.createElement("div");
      wrapper.className = "message message--" + type;

      var label = document.createElement("div");
      label.className = "message-label";
      label.textContent = type === "user" ? "You" : type === "error" ? "Error" : "UA Guide";

      var bubble = document.createElement("div");
      bubble.className = "message-bubble";

      if (type === "assistant") {
        bubble.innerHTML = formatAnswer(text);
      } else {
        bubble.textContent = text;
      }

      wrapper.appendChild(label);
      wrapper.appendChild(bubble);
      messages.appendChild(wrapper);

      scrollToBottom();
    }

    // ---- Format assistant answer (lightweight markdown) ----
    function formatAnswer(text) {
      var escaped = text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

      var lines = escaped.split("\n");
      var html = [];
      var inList = false;
      var listType = null;

      for (var i = 0; i < lines.length; i++) {
        var line = lines[i];

        var ulMatch = line.match(/^[\s]*[-*]\s+(.*)/);
        var olMatch = line.match(/^[\s]*(\d+)[.)]\s+(.*)/);

        if (ulMatch) {
          if (!inList || listType !== "ul") {
            if (inList) html.push("</" + listType + ">");
            html.push("<ul>");
            inList = true;
            listType = "ul";
          }
          html.push("<li>" + inlineFormat(ulMatch[1]) + "</li>");
        } else if (olMatch) {
          if (!inList || listType !== "ol") {
            if (inList) html.push("</" + listType + ">");
            html.push("<ol>");
            inList = true;
            listType = "ol";
          }
          html.push("<li>" + inlineFormat(olMatch[2]) + "</li>");
        } else {
          if (inList) {
            html.push("</" + listType + ">");
            inList = false;
            listType = null;
          }

          var trimmed = line.trim();
          if (trimmed === "") {
            if (html.length > 0 && html[html.length - 1] !== "") {
              html.push("");
            }
          } else {
            html.push("<p>" + inlineFormat(trimmed) + "</p>");
          }
        }
      }

      if (inList) {
        html.push("</" + listType + ">");
      }

      return html.filter(function (h) { return h !== ""; }).join("\n");
    }

    function inlineFormat(text) {
      return text
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
        .replace(/\*(.+?)\*/g, "<em>$1</em>")
        .replace(/`(.+?)`/g, "<code>$1</code>");
    }

    function scrollToBottom() {
      requestAnimationFrame(function () {
        chatArea.scrollTop = chatArea.scrollHeight;
      });
    }

    if (window.innerWidth > 768) {
      input.focus();
    }
  }
})();
