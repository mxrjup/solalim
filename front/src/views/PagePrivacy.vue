<script setup lang="ts">
  import { parityEnabled } from '@/config/features'
</script>

<template>
  <h1>Politique de Confidentialité</h1>
  <h2>Responsable des données</h2>
  <p>
    Le responsable du traitement est
    <strong class="todo">[À compléter par le CIVAM : nom, adresse et contact]</strong>. Pour toute
    question sur vos données, écrivez à ce contact.
  </p>
  <h2>RGPD</h2>
  <p>
    Conformément à la RGPD, voici les informations que le site retiendra à votre propos, et les
    raisons pour lesquelles il le fait. À l'exception de votre numéro de téléphone, ces informations
    sont indispensables au fonctionnement du service.
  </p>
  <ul>
    <li>
      Votre e-mail, pour vous authentifier et vous permettre de récupérer votre mot de passe en cas
      d'oubli.
    </li>
    <li>Vos nom et prénom, pour produire les listings de commandes aux producteurs.</li>
    <li>
      Votre numéro de téléphone, pour permettre aux organisateurs de vous prévenir, en cas de
      changement ou problème urgent à propos d'une commande, ou si vous oubliez de venir récupérer
      votre commande.
    </li>
    <li>Le contenu des commandes (produits, quantités, dates) passées sur le site.</li>
  </ul>
  <p>
    Nous ne faisons pas de prospection, nous ne cédons vos données à personne, ni gratuitement ni
    commercialement. Les organisateurs ne vous contacteront que pour les nécessités de la vie du
    réseau. Les producteurs n'ont par défaut pas accès à votre e-mail ni votre téléphone ; ils n'ont
    vos nom et prénom que sur les listings de commandes, et uniquement si vous commandez chez eux.
  </p>
  <p>
    Vous avez le droit de modifier les données vous concernant, ainsi que d'être désinscrit du site.
  </p>
  <h2>Effacer vos données</h2>
  <p>
    Pour demander l'effacement de votre compte, écrivez au contact du responsable des données
    (ci-dessus). Un administrateur national supprime alors définitivement votre compte : vos nom,
    prénom, e-mail et téléphone sont effacés, et les lignes du journal des actions ne gardent plus
    de lien avec vous.
  </p>
  <h2>Durée de conservation</h2>
  <ul>
    <li>
      Le journal des actions (qui a fait quoi, et quand) est gardé 12 mois, puis supprimé. Il ne
      contient ni votre nom ni votre e-mail, seulement un numéro de compte.
    </li>
    <li>
      Une session de connexion se ferme après 8 heures sans activité, et au bout de 7 jours au plus.
    </li>
    <li>
      Un compte est gardé tant que la personne l'utilise.
      <strong class="todo">[À compléter par le CIVAM : durée de conservation des comptes]</strong>
    </li>
    <li>
      Des sauvegardes de la base sont faites pour pouvoir restaurer le site. Un compte effacé reste dans les sauvegardes jusqu'à leur fin de conservation.
      <strong class="todo">[À compléter : durée de conservation des sauvegardes]</strong>
    </li>
  </ul>
  <h2>Cookie</h2>
  <p>
    Le site dépose un seul cookie, appelé cookie de session. Il vous garde connecté entre deux
    pages. Il est indispensable au fonctionnement, il ne sert pas à vous suivre, et il disparaît à
    la déconnexion. Il n'y a ni cookie de mesure d'audience ni cookie publicitaire.
  </p>
  <template v-if="parityEnabled">
    <h2>Fiche publique d'un producteur et annuaire</h2>
    <p>
      La fiche d'un producteur est publique : tout le monde peut lire son nom, son texte de
      présentation, son image et sa position sur la carte. Le producteur choisit ce qu'il écrit, et
      peut laisser la position vide. Un référent du réseau, ou un administrateur dont le périmètre
      couvre le réseau, peut aussi écrire le texte, l'image et la position à sa place. Cette
      position peut être celle d'une habitation : elle est alors visible de tous.
    </p>
    <p>
      L'annuaire d'un réseau est réservé à ses membres connectés. Un membre y voit les référents et
      les producteurs du réseau, et les régulateurs de son propre sous-groupe, avec leur nom, leur
      e-mail et leur téléphone. Les gestionnaires du réseau voient tous les membres.
    </p>
  </template>
  <h2>Carte des réseaux</h2>
  <p>
    Le fond de la carte vient d'OpenStreetMap (tile.openstreetmap.org). Quand vous ouvrez la page «
    Carte », votre navigateur télécharge ces images chez OpenStreetMap. OpenStreetMap reçoit alors
    votre adresse IP et l'adresse de la page. Voir la
    <a href="https://osmfoundation.org/wiki/Privacy_Policy"
      >politique de confidentialité d'OpenStreetMap</a
    >
    (en anglais). Les autres pages n'envoient rien à OpenStreetMap.
  </p>
</template>

<style scoped>
  .todo {
    background: var(--color-surface-alt);
    border: 1px dashed currentColor;
    padding: 0 0.25rem;
  }
</style>
