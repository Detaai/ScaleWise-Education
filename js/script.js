// ScaleWise Education — Shared Script

document.addEventListener('DOMContentLoaded', function () {
  var toggle = document.querySelector('.nav-toggle');
  var links = document.querySelector('.nav-links');

  if (toggle && links) {
    toggle.addEventListener('click', function () {
      links.classList.toggle('open');
    });
  }

  function loadMenuSettings() {
    if (!links) return Promise.resolve();
    return fetch('https://pjnvzwmvngbeoxrorucv.supabase.co/rest/v1/scalewise_menu_settings?id=eq.1&select=hidden_pages', {
      cache: 'no-store',
      headers: { apikey: 'sb_publishable_-oXkVL8n3FeA-YVqmU6_ug_hCNzs1Q3' },
    }).then(function (response) {
      if (!response.ok) throw new Error('Menu settings request failed (HTTP ' + response.status + ').');
      return response.json();
    }).then(function (rows) {
      if (!Array.isArray(rows) || rows.length !== 1 || !Array.isArray(rows[0].hidden_pages) ||
          rows[0].hidden_pages.some(function (path) { return typeof path !== 'string'; })) {
        throw new Error('Menu settings are invalid.');
      }
      links.querySelectorAll('a').forEach(function (link) {
        var item = link.closest('li');
        if (item) item.hidden = rows[0].hidden_pages.indexOf(link.getAttribute('href')) !== -1;
      });
      var notice = document.getElementById('menu-settings-error');
      if (notice) notice.remove();
    }).catch(function (error) {
      console.error('Could not load menu settings:', error);
      var notice = document.getElementById('menu-settings-error');
      if (!notice) {
        notice = document.createElement('p');
        notice.id = 'menu-settings-error';
        notice.setAttribute('role', 'status');
        notice.textContent = 'Menu settings are temporarily unavailable.';
        links.parentNode.appendChild(notice);
      }
    });
  }

  window.scalewiseMenuReady = loadMenuSettings();
  window.addEventListener('pageshow', function (event) {
    if (event.persisted) window.scalewiseMenuReady = loadMenuSettings();
  });

  // Highlight the current page link in the nav
  var currentPage = window.location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav-links a').forEach(function (link) {
    if (link.getAttribute('href') === currentPage) {
      link.classList.add('active');
    }
  });

  var programSelect = document.getElementById('program');
  var reptileDetails = document.getElementById('reptile-husbandry-details');
  var reptileCareType = document.getElementById('reptile-care-type');
  var reptileSpeciesField = document.getElementById('reptile-species-field');
  var reptileSpecies = document.getElementById('reptile-species');

  function updateReptileFields() {
    if (!programSelect || !reptileDetails || !reptileCareType || !reptileSpeciesField || !reptileSpecies) return;
    var isHusbandry = programSelect.value === 'Reptile Husbandry';
    reptileDetails.hidden = !isHusbandry;
    reptileCareType.required = isHusbandry;
    var needsSpecies = isHusbandry && reptileCareType.value === 'Specific species';
    reptileSpeciesField.hidden = !needsSpecies;
    reptileSpecies.required = needsSpecies;
  }

  if (programSelect) {
    programSelect.addEventListener('change', updateReptileFields);
    if (reptileCareType) reptileCareType.addEventListener('change', updateReptileFields);
    programSelect.closest('form').addEventListener('reset', function () {
      setTimeout(updateReptileFields, 0);
    });
    updateReptileFields();
  }

  // Web3Forms submission handler — reused for the booking form and the review form
  function wireWeb3Form(formId, confirmationId, errorId) {
    var form = document.getElementById(formId);
    if (!form) return;

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var confirmation = document.getElementById(confirmationId);
      var error = document.getElementById(errorId);
      var submitButton = form.querySelector('button[type="submit"]');

      if (error) error.hidden = true;
      if (confirmation) confirmation.hidden = true;
      if (submitButton) submitButton.disabled = true;

      fetch(form.action, {
        method: 'POST',
        body: new FormData(form),
        headers: { Accept: 'application/json' },
      })
        .then(function (response) { return response.json(); })
        .then(function (data) {
          if (data.success) {
            if (confirmation) {
              confirmation.hidden = false;
              confirmation.scrollIntoView({ behavior: 'smooth' });
            }
            form.reset();
          } else if (error) {
            error.hidden = false;
            error.scrollIntoView({ behavior: 'smooth' });
          }
        })
        .catch(function () {
          if (error) {
            error.hidden = false;
            error.scrollIntoView({ behavior: 'smooth' });
          }
        })
        .finally(function () {
          if (submitButton) submitButton.disabled = false;
        });
    });
  }

  wireWeb3Form('booking-form', 'booking-confirmation', 'booking-error');
  wireWeb3Form('review-form', 'review-confirmation', 'review-error');
  wireWeb3Form('adoption-form', 'adoption-confirmation', 'adoption-error');

  var pageMap = {
    'index.html': 'home',
    'about.html': 'about',
    'programs.html': 'programs',
    'species.html': 'species',
    'conservation.html': 'conservation',
    'animal-care.html': 'animal-care',
    'adoption.html': 'adoption',
    'faq.html': 'faq',
    'reviews.html': 'reviews',
    'safety.html': 'safety',
    'contact.html': 'contact',
    'gallery.html': 'gallery',
    'legal.html': 'legal'
  };
  var pageName = window.location.pathname.split('/').pop() || 'index.html';
  var pageSlug = pageMap[pageName];
  var main = document.querySelector('main');

  if (pageSlug && main) {
    fetch('https://pjnvzwmvngbeoxrorucv.supabase.co/rest/v1/scalewise_page_published?slug=eq.' +
      encodeURIComponent(pageSlug) + '&select=content', {
      cache: 'no-store',
      headers: { apikey: 'sb_publishable_-oXkVL8n3FeA-YVqmU6_ug_hCNzs1Q3' }
    }).then(function (response) {
      if (!response.ok) throw new Error('Could not load published page content.');
      return response.json();
    }).then(function (rows) {
      if (Array.isArray(rows) && rows.length === 1 && typeof rows[0].content === 'string') {
        main.innerHTML = rows[0].content;
      }
    }).catch(function (error) {
      console.error('Could not apply published page content:', error);
    });
  }
});
