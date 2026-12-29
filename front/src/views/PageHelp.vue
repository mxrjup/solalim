<script setup lang="ts">
  import { parityEnabled } from '@/config/features'
</script>

<template>
  <div class="help">
    <h1>Aide</h1>
    <p>Cette page explique comment utiliser Solalim, étape par étape.</p>
    <p><a href="#decouvrir">Découvrir l'application</a> : une visite en 4 étapes.</p>

    <nav aria-label="Sommaire de l'aide">
      <h2>Sommaire</h2>
      <ul>
        <li><a href="#decouvrir">Découvrir l'application</a></li>
        <li><a href="#tout-le-monde">Pour tout le monde</a></li>
        <li><a href="#compte">Se connecter, changer son mot de passe</a></li>
        <li><a href="#gerer">Pour gérer les réseaux</a></li>
        <li v-if="parityEnabled">
          <a href="#administration">Voir ses réseaux en un coup d'œil</a>
        </li>
        <li v-if="parityEnabled"><a href="#acheter">Commander des produits</a></li>
        <li v-if="parityEnabled"><a href="#commandes">Gérer une commande</a></li>
        <li v-if="parityEnabled"><a href="#sous-groupes">Gérer les sous-groupes</a></li>
        <li v-if="parityEnabled"><a href="#candidatures">Répondre aux candidatures</a></li>
        <li v-if="parityEnabled"><a href="#membres">Gérer les membres d'un réseau</a></li>
        <li v-if="parityEnabled"><a href="#annuaire">Voir l'annuaire d'un réseau</a></li>
        <li v-if="parityEnabled">
          <a href="#producteurs">Lire et écrire une fiche de producteur</a>
        </li>
        <li v-if="parityEnabled"><a href="#messages">Lire et écrire des messages</a></li>
        <li><a href="#comptes">Pour gérer les comptes</a></li>
        <li v-if="parityEnabled"><a href="#pages">Écrire les pages d'information</a></li>
        <li v-if="parityEnabled"><a href="#journal">Voir le journal des actions</a></li>
        <li v-if="parityEnabled"><a href="#support">Aider une personne (support)</a></li>
        <li><a href="#roles">Qui peut faire quoi ?</a></li>
      </ul>
    </nav>

    <section id="decouvrir" aria-labelledby="decouvrir-titre">
      <h2 id="decouvrir-titre">Découvrir l'application</h2>
      <p>Suivez ces étapes à votre rythme. Vous pouvez arrêter à tout moment.</p>
      <p>
        Au clavier : à l'ouverture d'une page, la première touche Tab montre le lien « Aller au contenu ».
        Appuyez sur Entrée pour passer le menu et aller droit au contenu de la page.
      </p>
      <ol>
        <li>
          Ouvrez la page <RouterLink to="/network">Réseaux</RouterLink> avec le bouton « Réseaux »
          en haut de l'écran.
        </li>
        <li>Lisez la liste. Pour voir plus de réseaux, cliquez sur « Suivant » en bas.</li>
        <li>Cliquez sur « Voir les détails » sous un réseau pour lire sa présentation.</li>
        <li>Revenez ici à tout moment avec le bouton « Aide » en haut de l'écran.</li>
      </ol>
    </section>

    <section id="tout-le-monde" aria-labelledby="tout-le-monde-titre">
      <h2 id="tout-le-monde-titre">Pour tout le monde</h2>

      <template v-if="parityEnabled">
        <h3>Lire la page d'accueil</h3>
        <p>
          Sans connexion, l'accueil présente le site, puis la liste des réseaux, 10 par page. Cliquez
          sur « Rejoindre » : on vous propose de vous connecter ou de créer un compte, puis vous
          revenez au réseau choisi. Une fois connecté, il montre vos réseaux et le
          nombre de commandes ouvertes dans chacun. Cliquez sur « Voir les commandes en cours » pour
          commander. Les réseaux que vous n'avez pas rejoints sont dessous : cliquez sur un nom pour
          voir le réseau et le rejoindre.
        </p>
      </template>

      <h3>Voir la liste des réseaux</h3>
      <ol>
        <li>Cliquez sur « Réseaux » en haut de l'écran.</li>
        <li>
          Les réseaux s'affichent, 10 par page. Chaque réseau montre sa commune, son département et
          sa région.
        </li>
        <li>
          Pour voir les réseaux d'une seule région, choisissez-la dans la liste « Région ». Pour
          revenir à tous les réseaux, choisissez « Toutes les régions ».
        </li>
        <li v-if="parityEnabled">
          Pour chercher un réseau, écrivez un ou plusieurs mots dans « Rechercher un réseau », puis
          cliquez sur « Rechercher ». Les mots sont cherchés dans le nom, la description courte, la
          commune et le département. Les majuscules et les accents ne comptent pas. Chaque mot doit
          être trouvé. Pour revoir tous les réseaux, videz le champ et cliquez sur « Rechercher ».
        </li>
        <li>Utilisez « Précédent » et « Suivant » pour changer de page.</li>
      </ol>

      <h3>Voir les réseaux sur une carte</h3>
      <ol>
        <li>Cliquez sur « Carte » en haut de l'écran.</li>
        <li>
          Cliquez sur « Afficher la carte ». Les fonds de plan viennent d'OpenStreetMap, un service
          externe : ils ne se chargent qu'après ce clic.
        </li>
        <li>
          Chaque grand cercle vert est un réseau. Cliquez sur un point avec la souris pour voir son
          nom et ouvrir sa fiche. Au clavier, utilisez la liste sous la carte.
        </li>
        <li>
          Sous la carte, la liste donne les mêmes réseaux, avec leur commune. Elle marche au
          clavier.
        </li>
        <li>Seuls les réseaux visibles, actifs et rattachés à une commune sont sur la carte.</li>
        <li v-if="parityEnabled">
          Les petits cercles bruns sont les producteurs qui ont donné leur position. Une deuxième
          liste, sous la carte, donne les mêmes producteurs.
        </li>
      </ol>

      <h3>Voir un réseau</h3>
      <ol>
        <li>Dans la liste, cliquez sur « Voir les détails ».</li>
        <li>
          Vous voyez le nom, la commune, la description courte, la description et la date de
          création du réseau.
        </li>
        <li>Pour revenir, cliquez sur « Retour à la liste ».</li>
      </ol>

      <template v-if="parityEnabled">
        <h3>Rejoindre ou quitter un réseau</h3>
        <ol>
          <li>
            Connectez-vous, puis ouvrez le réseau. La partie « Votre adhésion » dit votre statut.
          </li>
          <li>
            Pour rejoindre le réseau, cliquez sur « Rejoindre le réseau ». Un responsable du réseau
            répond à votre candidature. Certains réseaux acceptent tout de suite une personne déjà
            membre d'un autre réseau.
          </li>
          <li>
            Tant que la candidature est en attente, vous pouvez cliquer sur « Annuler ma candidature
            ».
          </li>
          <li>
            Pour quitter le réseau, cliquez sur « Quitter le réseau », puis sur « Confirmer le
            départ ». Vous n'êtes alors plus acheteur ni régulateur. Un rôle de référent ou de
            producteur reste : demandez à un responsable de le retirer.
          </li>
        </ol>
      </template>

      <template v-if="parityEnabled">
        <h3>Lire les pages d'information et les mentions légales</h3>
        <ol>
          <li>
            En bas de chaque page, cliquez sur « Pages d'information » pour voir toutes les pages,
            ou sur « Mentions légales ».
          </li>
          <li>Cliquez sur le titre d'une page pour la lire.</li>
          <li>
            Pour chercher, écrivez un mot dans « Rechercher dans les pages », puis cliquez sur «
            Rechercher ». Le mot est cherché dans les titres et dans les textes. Pour revoir toutes
            les pages, videz le champ et cliquez sur « Rechercher ».
          </li>
        </ol>
      </template>

      <h3>Savoir comment le site limite son impact sur l'environnement</h3>
      <p>
        En bas de chaque page, cliquez sur « Écoconception ». La page
        <RouterLink to="/eco-conception">Écoconception</RouterLink> donne le score du site et nos
        engagements.
      </p>
    </section>

    <section id="compte" aria-labelledby="compte-titre">
      <h2 id="compte-titre">Se connecter, changer son mot de passe</h2>

      <h3>Se connecter</h3>
      <ol>
        <li>Cliquez sur « Connexion » en haut de l'écran (dans le menu sur téléphone).</li>
        <li>Écrivez votre adresse e-mail et votre mot de passe.</li>
        <li>Cliquez sur « Se connecter ».</li>
      </ol>
      <p v-if="!parityEnabled">
        Pas de compte ? Un administrateur de votre région le crée pour vous. Mot de passe oublié ?
        Demandez-en un nouveau à un administrateur.
      </p>

      <template v-if="parityEnabled">
        <h3>Mot de passe oublié</h3>
        <ol>
          <li>Sur la page « Connexion », cliquez sur « Mot de passe oublié ? ».</li>
          <li>Écrivez l'adresse e-mail de votre compte, puis cliquez sur « Recevoir un lien ».</li>
          <li>Ouvrez le lien de l'e-mail dans l'heure. Il marche une seule fois.</li>
          <li>Écrivez deux fois votre nouveau mot de passe, puis cliquez sur « Enregistrer ».</li>
          <li>Connectez-vous. Vous êtes déconnecté partout.</li>
        </ol>
        <p>
          Pas d'e-mail ? Regardez dans les messages indésirables, ou demandez un nouveau mot de
          passe à un administrateur.
        </p>
        <h3>Créer son compte</h3>
        <ol>
          <li>Sur la page « Connexion », cliquez sur « Créer un compte ».</li>
          <li>
            Écrivez votre prénom, votre nom et votre adresse e-mail. Le téléphone est facultatif.
          </li>
          <li>Choisissez un mot de passe de 12 caractères au moins. Écrivez-le deux fois.</li>
          <li>Cliquez sur « Créer mon compte ». Vous êtes alors connecté.</li>
          <li>Pour commander, rejoignez ensuite un réseau.</li>
        </ol>
      </template>

      <h3>Première connexion : choisir son mot de passe</h3>
      <ol>
        <li>L'administrateur vous donne un mot de passe temporaire.</li>
        <li>Après la connexion, la page « Changer mon mot de passe » s'ouvre.</li>
        <li>
          Écrivez le mot de passe temporaire dans « Mot de passe actuel », puis deux fois votre
          nouveau mot de passe.
        </li>
        <li>Le nouveau mot de passe a 12 caractères au moins.</li>
        <li>Cliquez sur « Enregistrer ».</li>
      </ol>
      <p>Les autres pages restent fermées tant que le mot de passe temporaire n'est pas changé.</p>

      <h3>Changer son mot de passe plus tard</h3>
      <ol>
        <li v-if="parityEnabled">
          Une fois connecté, cliquez sur « Mon compte » en haut de l'écran, puis sur « Changer mon
          mot de passe ».
        </li>
        <li v-else>Une fois connecté, cliquez sur « Mon mot de passe » en haut de l'écran.</li>
        <li>Écrivez votre mot de passe actuel, puis deux fois le nouveau.</li>
        <li>Cliquez sur « Enregistrer ».</li>
      </ol>
      <p>Vos autres connexions, sur d'autres appareils, sont alors fermées.</p>

      <template v-if="parityEnabled">
        <h3>Changer son nom ou son téléphone</h3>
        <ol>
          <li>Cliquez sur « Mon compte » en haut de l'écran (dans le menu sur téléphone).</li>
          <li>Changez votre prénom, votre nom ou votre téléphone. Le téléphone est facultatif.</li>
          <li>Cliquez sur « Enregistrer ».</li>
        </ol>
        <p>Pour changer votre adresse e-mail, demandez à un administrateur.</p>

        <h3>Fermer son compte</h3>
        <ol>
          <li>Sur la page « Mon compte », cliquez sur « Fermer mon compte ».</li>
          <li>Lisez le message, puis cliquez sur « Confirmer la fermeture ».</li>
        </ol>
        <p>
          Vous quittez alors tous vos réseaux. Seul un administrateur national peut rouvrir le
          compte et effacer vos données. Un administrateur ne peut pas fermer son propre compte.
        </p>
      </template>

      <h3>Se déconnecter</h3>
      <p>
        Cliquez sur « Déconnexion » en haut de l'écran (dans le menu sur téléphone). Sur un
        ordinateur partagé, déconnectez-vous toujours.
      </p>
    </section>

    <section id="gerer" aria-labelledby="gerer-titre">
      <h2 id="gerer-titre">Pour gérer les réseaux</h2>
      <p>
        Pour créer, modifier ou supprimer un réseau, vous devez être connecté et avoir le bon rôle
        (voir <a href="#roles">Qui peut faire quoi ?</a>). Les boutons s'affichent seulement si
        votre rôle le permet.
      </p>

      <h3>Créer un réseau</h3>
      <ol>
        <li>Dans la liste des réseaux, cliquez sur « Créer un réseau ».</li>
        <li>Remplissez le nom et choisissez une image.</li>
        <li>
          Choisissez la commune : tapez au moins 2 lettres de son nom, ou le début de son code
          INSEE. Un message dit combien de communes sont trouvées. Cliquez sur la bonne commune dans
          la liste. La commune est obligatoire. Un admin régional voit seulement les communes de ses
          régions.
        </li>
        <li>
          La position est facultative. Elle place le réseau sur la carte : écrivez un code Plus
          complet (8FW4V75V+8Q) ou deux nombres GPS (43.6119, 3.8772). Laissez le champ vide pour
          placer le réseau au centre de sa commune. Pour revenir au centre de la commune plus tard,
          videz le champ et enregistrez.
        </li>
        <li>
          La description courte (300 caractères au plus) et la description sont facultatives. La
          description a une barre d'outils : gras, italique, titres, listes et liens.
        </li>
        <li>
          Cochez ou décochez « Visible » et « Actif ». Un réseau non visible n'est pas dans la liste
          publique ni sur la carte. Seuls les admins et ses référents le voient, avec la mention «
          Masqué ». Un réseau non actif porte la mention « Inactif ». Seul un admin de la
          région du réseau, ou un admin national, voit la case « Actif ». Un référent peut rendre son
          réseau visible ou masqué, pas l'arrêter.
        </li>
        <li>L'image doit être un fichier JPEG, PNG ou WebP de 5 Mo au plus.</li>
        <li>Cliquez sur « Enregistrer ».</li>
      </ol>

      <h3>Modifier un réseau</h3>
      <ol>
        <li>Ouvrez le réseau, puis cliquez sur « Modifier ».</li>
        <li>
          Changez les champs, puis cliquez sur « Enregistrer ». L'image est gardée si vous n'en
          choisissez pas une autre.
        </li>
        <li>Un référent ne peut pas changer la commune de son réseau : il demande à un admin.</li>
        <li>
          Si un admin change la commune, la position est vidée : le réseau va au centre de la
          nouvelle commune. Pour garder l'ancienne position, écrivez-la de nouveau. La page la
          rappelle.
        </li>
      </ol>

      <h3>Supprimer un réseau</h3>
      <ol>
        <li>Ouvrez le réseau, puis cliquez sur « Supprimer ».</li>
        <li>Une fenêtre vous demande de confirmer.</li>
        <li>
          Cliquez sur « Supprimer définitivement » pour confirmer, ou sur « Annuler » pour garder le
          réseau.
        </li>
        <li v-if="parityEnabled">
          Un réseau qui a des commandes ne peut pas être supprimé. Pour le fermer, un admin le
          modifie et décoche « Actif ».
        </li>
      </ol>
      <p>Attention : un réseau supprimé ne revient pas.</p>

      <h3>Si un message d'erreur s'affiche</h3>
      <p>
        Lisez le message en rouge. Il dit quoi corriger, par exemple un champ obligatoire vide. Le
        message s'affiche aussi sous le champ à corriger. Les champs marqués d'un astérisque (*)
        sont obligatoires.
      </p>
    </section>

    <section v-if="parityEnabled" id="administration" aria-labelledby="administration-titre">
      <h2 id="administration-titre">Voir ses réseaux en un coup d'œil</h2>
      <p>Pour les référents, les producteurs et les admins.</p>
      <ol>
        <li>Cliquez sur « Administration » en haut de l'écran (dans le menu sur téléphone).</li>
        <li>
          Vous voyez vos réseaux, 10 par page. Si vous en avez plusieurs, cliquez sur un nom en haut
          de la page pour aller à ce réseau.
        </li>
        <li>
          Pour chaque réseau, la page montre les commandes en cours : état, dates, producteur, et la
          mention « Sans achat » si personne n'a encore commandé. Un producteur voit seulement ses
          propres commandes. S'il y a plus de 10 commandes en cours, utilisez « Suivant » et
          « Précédent » sous la liste du réseau.
        </li>
        <li>Un référent ou un admin voit aussi le nombre de candidatures en attente.</li>
        <li>Cliquez sur le nom d'une commande pour la modifier ou changer son état.</li>
        <li>
          Sous « Actions », ouvrez le réseau, ses membres, ses sous-groupes, son annuaire ou ses
          messages.
        </li>
      </ol>
    </section>

    <section v-if="parityEnabled" id="acheter" aria-labelledby="acheter-titre">
      <h2 id="acheter-titre">Commander des produits</h2>
      <p>Pour les acheteurs d'un réseau.</p>
      <h3>Voir les commandes en cours</h3>
      <ol>
        <li>
          Une fois connecté, cliquez sur « Mes commandes » en haut de l'écran (dans le menu sur
          téléphone).
        </li>
        <li>
          Pour chaque réseau, la page montre les commandes en cours, les dates, le nombre de jours
          qui restent, vos achats et les derniers messages.
        </li>
      </ol>
      <h3>Commander, changer ou annuler</h3>
      <ol>
        <li>Cliquez sur « Commander ». Le bouton existe seulement si la commande est ouverte.</li>
        <li>
          Écrivez une quantité pour chaque produit voulu. Certains produits se commandent par
          fraction, par exemple 0,5. La page l'indique.
        </li>
        <li>Vérifiez le total, puis cliquez sur « Enregistrer mes achats ».</li>
        <li>
          Si un produit n'est plus disponible en quantité suffisante, la page dit la quantité que
          vous gardez. Le premier qui commande est servi en premier.
        </li>
        <li>
          Vous pouvez changer vos quantités tant que la commande est ouverte. Pour annuler un achat,
          effacez sa quantité, puis enregistrez.
        </li>
        <li>
          Si vous quittez la page avant d'enregistrer, l'application vous demande de confirmer.
        </li>
      </ol>
      <h3>Revoir ses achats</h3>
      <p>
        Quand la commande est gelée, cliquez sur « Voir la commande ». Un tableau montre vos achats
        et leur montant.
      </p>
      <p>
        Pour voir tous vos achats, aussi ceux des commandes terminées, cliquez sur « Voir
        l'historique de mes achats » dans la page « Mes commandes ».
      </p>
      <h3>Voir son rang</h3>
      <p>
        La page « Mon compte » montre votre rang et le total de vos achats. Seules les commandes
        gelées et terminées comptent. Vous voyez seulement votre rang. L'admin national voit le
        classement de tous les acheteurs.
      </p>
    </section>

    <section v-if="parityEnabled" id="commandes" aria-labelledby="commandes-titre">
      <h2 id="commandes-titre">Gérer une commande</h2>
      <p>
        Pour le référent du réseau, l'admin de sa région, l'admin national, et le producteur pour
        ses propres commandes.
      </p>
      <h3>Créer une commande</h3>
      <ol>
        <li>Cliquez sur « Administration » en haut de l'écran (dans le menu sur téléphone).</li>
        <li>
          Sous le réseau, cliquez sur « Créer une commande ». La commande a le nom du mois, par
          exemple « Janvier 2027 ». Elle est en préparation : les acheteurs ne la voient pas.
        </li>
        <li>
          Changez le nom, les dates et la description, puis cliquez sur « Enregistrer ». Un
          producteur est toujours le producteur de ses commandes. Un référent ou un admin peut
          choisir un autre producteur.
        </li>
        <li>
          Pour reprendre la présentation du producteur, cliquez sur « Ajouter le texte de la fiche
          du producteur ». Le texte s'ajoute à la fin de la description. Enregistrez ensuite.
        </li>
      </ol>
      <h3>Copier une ancienne commande</h3>
      <ol>
        <li>Ouvrez l'ancienne commande : elle est sous le réseau, ou dans « Archives ».</li>
        <li>
          Sous « Copier cette commande », choisissez le réseau. Pour un autre réseau, cliquez
          d'abord sur « Voir mes autres réseaux ».
        </li>
        <li>Cliquez sur « Créer la copie ». La nouvelle commande s'ouvre, en préparation.</li>
        <li>Les quotas, les dates, le producteur et les achats ne sont pas copiés.</li>
      </ol>
      <h3>Gérer les produits d'une commande</h3>
      <ol>
        <li>Sur la page de la commande, cliquez sur « Gérer les produits ».</li>
        <li>
          Pour ajouter un produit, remplissez au moins le nom, le prix et l'unité, puis cliquez sur
          « Ajouter ». L'unité est simplifiée : « kilo » devient « kg », « 0,5 kg » devient « 500g »
          et le poids est rempli. Si vous changez l'unité plus tard, le poids change aussi :
          vérifiez-le.
        </li>
        <li>
          Le quota est la quantité maximale que tous les acheteurs peuvent commander ensemble. Sans
          quota, il n'y a pas de limite. La fraction commandable permet de commander une partie
          d'une unité : 0,5 pour une demi-unité.
        </li>
        <li>
          Pour reprendre des produits d'une autre commande, cliquez sur « Importer des produits
          d'une autre commande ». Choisissez la commande, cochez les produits, puis cliquez sur «
          Importer les produits cochés ».
        </li>
        <li>L'image est coupée en carré et réduite avant l'envoi.</li>
        <li>« Monter » et « Descendre » changent l'ordre des produits.</li>
        <li>
          Avant d'ouvrir la commande, cliquez sur « Prévisualiser la commande » dans la page de la
          commande. Vous voyez les produits comme les acheteurs les verront.
        </li>
        <li>
          « Modifier » ouvre le produit dans le formulaire, sous la liste. « Supprimer » demande de
          confirmer.
        </li>
        <li>Une commande gelée ou terminée ne se modifie plus.</li>
      </ol>
      <h3>Voir et modifier les achats des membres</h3>
      <p>
        Pour ceux qui gèrent le réseau, le producteur de la commande et les régulateurs. Un
        régulateur voit seulement son sous-groupe.
      </p>
      <ol>
        <li>
          Sur la page de la commande, cliquez sur « Voir les achats des membres ». Un régulateur
          passe par « Mes commandes », puis « Achats des membres ».
        </li>
        <li>Le tableau montre les quantités de chaque membre, et les totaux.</li>
        <li>
          Pour changer un achat, cliquez sur « Modifier » à côté du membre. Écrivez les quantités
          sous le tableau, puis enregistrez. Une quantité effacée retire l'achat.
        </li>
        <li>
          Si vous fermez la saisie, changez de membre ou quittez la page avant d'enregistrer,
          l'application vous demande de confirmer.
        </li>
        <li>Les quotas s'appliquent. Une commande gelée ou terminée ne se modifie plus.</li>
      </ol>
      <h3>Voir le récapitulatif d'une commande</h3>
      <ol>
        <li>Dans « Achats des membres », cliquez sur « Voir le récapitulatif ».</li>
        <li>
          Le premier tableau donne, par produit, la quantité, le nombre de cartons à commander, le
          poids et le montant. Le second donne les produits, le poids et le montant de chaque
          acheteur.
        </li>
        <li>Si le réseau a des sous-groupes, choisissez-en un pour voir ses totaux seulement.</li>
        <li>Cochez la case pour voir aussi les produits et les acheteurs sans achat.</li>
        <li>
          Sous « Télécharger », choisissez un fichier : Excel, PDF, ou des cartes à imprimer pour la
          distribution. Le fichier suit vos choix : le sous-groupe et la case.
        </li>
      </ol>
      <h3>Envoyer leurs achats aux acheteurs</h3>
      <p>Pour ceux qui gèrent le réseau, quand la commande est gelée.</p>
      <ol>
        <li>Sur la page de la commande, cliquez sur « Écrire aux acheteurs ».</li>
        <li>Décochez les personnes qui ne doivent rien recevoir.</li>
        <li>
          Changez l'objet et le texte si besoin. Les mots entre doubles accolades sont remplacés
          pour chaque acheteur, par exemple par la liste de ses achats.
        </li>
        <li>
          Cliquez sur « Envoyer ». La page montre le texte envoyé. Elle dit aussi combien de
          personnes ne reçoivent rien, car leur compte est désactivé. Pour la même commande, attendez
          une heure avant un nouvel envoi.
        </li>
      </ol>
      <h3>Changer l'état d'une commande</h3>
      <ul>
        <li><strong>En préparation</strong> : les acheteurs ne voient pas la commande.</li>
        <li><strong>Ouverte</strong> : les acheteurs peuvent commander.</li>
        <li>
          <strong>Admins seulement</strong> : les acheteurs voient la commande, mais ne la changent
          plus.
        </li>
        <li><strong>Gelée</strong> : personne ne change plus la commande.</li>
        <li><strong>Terminée</strong> : la commande est finie.</li>
      </ul>
      <ol>
        <li>Dans « Administration », cliquez sur le nom de la commande.</li>
        <li>
          Un référent ou un admin choisit un état, puis clique sur « Changer l'état ». Il peut
          revenir à un état d'avant.
        </li>
        <li>
          Si vous rouvrez une commande et que sa date de gel est passée, changez cette date et
          enregistrez. Sinon, la commande est gelée de nouveau la nuit suivante.
        </li>
        <li>
          Un producteur avance d'un état à la fois : ouverte, gelée, terminée. Il ne peut pas
          revenir en arrière. En cas d'erreur, il demande au référent du réseau.
        </li>
      </ol>
      <h3>Comparer les achats de plusieurs commandes</h3>
      <ol>
        <li>Dans « Administration », sous « Actions », cliquez sur « Achats par commande ».</li>
        <li>
          Cochez les états des commandes à voir. Le tableau montre chaque acheteur, son montant dans
          chaque commande et son total. Il y a 10 commandes au plus par page.
        </li>
        <li>Un producteur voit seulement ses propres commandes.</li>
        <li>Pour garder le tableau, cliquez sur « Télécharger ce tableau (PDF) ».</li>
      </ol>
      <h3>Voir les archives</h3>
      <ol>
        <li>Dans « Administration », sous « Actions », cliquez sur « Archives ».</li>
        <li>Vous voyez les commandes terminées du réseau, la plus récente d'abord.</li>
        <li>
          Pour faire le ménage, cliquez sur « Supprimer les commandes sans achat », puis confirmez.
          Un producteur supprime seulement ses propres commandes. Cette action est définitive.
        </li>
      </ol>
      <h3>Supprimer une commande</h3>
      <p>
        En bas de la page de la commande, cliquez sur « Supprimer la commande », puis confirmez.
        Cette action est définitive.
      </p>
    </section>

    <section v-if="parityEnabled" id="sous-groupes" aria-labelledby="sous-groupes-titre">
      <h2 id="sous-groupes-titre">Gérer les sous-groupes</h2>
      <p>
        Un sous-groupe est une partie d'un réseau, souvent un lieu de retrait. Il est facultatif.
        Pour le référent du réseau, l'admin de sa région et l'admin national.
      </p>
      <ol>
        <li>Ouvrez le réseau, puis cliquez sur « Sous-groupes ».</li>
        <li>
          Pour ajouter : tapez le nom (100 caractères au plus), puis cliquez sur « Ajouter ». Deux
          sous-groupes d'un réseau ont des noms différents.
        </li>
        <li>
          Pour renommer : cliquez sur « Renommer », changez le nom, puis cliquez sur « Enregistrer
          ».
        </li>
        <li>
          Pour supprimer : cliquez sur « Supprimer », puis sur « Supprimer définitivement ». Un
          sous-groupe qui a encore des membres ne peut pas être supprimé : changez d'abord ses
          membres de sous-groupe.
        </li>
      </ol>
    </section>

    <section v-if="parityEnabled" id="candidatures" aria-labelledby="candidatures-titre">
      <h2 id="candidatures-titre">Répondre aux candidatures</h2>
      <p>Pour le référent du réseau, l'admin de sa région et l'admin national.</p>
      <ol>
        <li>Dans la liste des réseaux, cliquez sur « Candidatures en attente ».</li>
        <li>
          Vous voyez les candidatures de tous les réseaux que vous gérez, la plus ancienne d'abord.
        </li>
        <li>
          Cliquez sur « Accepter » : la personne devient acheteur du réseau. Cliquez sur « Refuser »
          : la candidature est fermée. La personne peut refaire une candidature. Elle reçoit votre
          réponse par e-mail si l'envoi d'e-mails est réglé sur le site. Sinon, prévenez-la.
        </li>
        <li>Vous ne pouvez pas répondre à votre propre candidature.</li>
        <li>
          Pour gagner du temps, ouvrez le réseau, cliquez sur « Membres », puis sur « Activer la
          validation automatique ». Une personne déjà acheteur dans un autre réseau rejoint alors le
          vôtre tout de suite. Les autres attendent votre réponse. Les candidatures déjà en attente
          ne changent pas.
        </li>
      </ol>
    </section>

    <section v-if="parityEnabled" id="membres" aria-labelledby="membres-titre">
      <h2 id="membres-titre">Gérer les membres d'un réseau</h2>
      <p>Pour le référent du réseau, l'admin de sa région et l'admin national.</p>
      <ol>
        <li>Ouvrez le réseau, puis cliquez sur « Membres ».</li>
        <li>
          Chaque membre a son nom, son e-mail et son téléphone. Cochez ses rôles : acheteur,
          candidat, producteur, référent du réseau, régulateur du sous-groupe.
        </li>
        <li>Choisissez son sous-groupe. Un régulateur doit avoir un sous-groupe.</li>
        <li>
          Cliquez sur le bouton « Enregistrer » de ce membre. Chaque changement va dans le journal.
        </li>
        <li>Un membre sans aucun rôle quitte le réseau : il n'est plus dans la liste.</li>
        <li>
          Vous ne pouvez pas changer vous-même votre rôle acheteur ou candidat. Seul l'admin
          national change un compte arrêté ou un compte admin.
        </li>
      </ol>
    </section>

    <section v-if="parityEnabled" id="annuaire" aria-labelledby="annuaire-titre">
      <h2 id="annuaire-titre">Voir l'annuaire d'un réseau</h2>
      <p>Pour les membres du réseau et pour ceux qui le gèrent.</p>
      <ol>
        <li>Ouvrez le réseau, puis cliquez sur « Annuaire ».</li>
        <li>
          Un membre voit les référents et les producteurs du réseau, et les régulateurs de son
          sous-groupe. Il ne voit pas les autres acheteurs.
        </li>
        <li>
          Le référent, l'admin de la région et l'admin national voient tous les membres. Ils peuvent
          choisir un sous-groupe, puis cliquer sur « Afficher ».
        </li>
        <li>Cliquez sur une adresse e-mail ou un numéro pour écrire ou appeler.</li>
        <li>Un candidat voit l'annuaire quand le réseau l'a accepté comme acheteur.</li>
      </ol>
    </section>

    <section v-if="parityEnabled" id="producteurs" aria-labelledby="producteurs-titre">
      <h2 id="producteurs-titre">Lire et écrire une fiche de producteur</h2>
      <p>La fiche présente un producteur. Tout le monde peut la lire, même sans compte.</p>
      <h3>Ouvrir une fiche</h3>
      <ol>
        <li>
          Vous êtes producteur : cliquez sur « Mon compte », puis sur « Voir ma fiche de producteur
          ».
        </li>
        <li>
          Vous êtes membre du réseau : ouvrez l'annuaire du réseau, puis cliquez sur « Fiche de »
          suivi du nom du producteur.
        </li>
      </ol>
      <h3>Modifier une fiche</h3>
      <p>Pour le producteur, et pour ceux qui gèrent un de ses réseaux.</p>
      <ol>
        <li>Sur la fiche, cliquez sur « Modifier la fiche ».</li>
        <li>Écrivez la description. Choisissez une image si vous le voulez.</li>
        <li>
          Pour placer le producteur sur la carte, écrivez sa position : un code Plus complet
          (exemple : 8FW4V75V+8Q) ou deux nombres GPS (exemple : 43.6119, 3.8772).
        </li>
        <li>La position est publique, comme le nom. Pour ne pas la montrer, videz ce champ.</li>
        <li>Cliquez sur « Enregistrer ».</li>
      </ol>
    </section>

    <section v-if="parityEnabled" id="messages" aria-labelledby="messages-titre">
      <h2 id="messages-titre">Lire et écrire des messages</h2>
      <h3>Lire les messages</h3>
      <ol>
        <li>
          Une fois connecté, cliquez sur « Messages » en haut de l'écran (dans le menu sur
          téléphone).
        </li>
        <li>
          Vous voyez les messages de vos réseaux et les messages à tout le monde, le plus récent
          d'abord. Sous le titre, la page dit à qui est le message, et sa date.
        </li>
        <li>Un candidat voit les messages quand le réseau l'a accepté.</li>
      </ol>
      <h3>Écrire à un réseau</h3>
      <p>Pour le référent du réseau, ses producteurs, l'admin de sa région et l'admin national.</p>
      <ol>
        <li>Ouvrez le réseau, puis cliquez sur « Messages ».</li>
        <li>
          Écrivez un titre (100 caractères au plus) et un texte court (280 caractères au plus), puis
          cliquez sur « Publier ». Tous les membres du réseau voient le message.
        </li>
        <li>
          Pour changer un message, cliquez sur « Modifier ». Pour l'enlever, cliquez sur « Supprimer
          », puis sur « Supprimer définitivement ». Un producteur change seulement ses propres
          messages.
        </li>
        <li>Admin régional : pour changer les messages d'un réseau, ouvrez d'abord ce réseau.</li>
      </ol>
      <h3>Écrire à tout le monde</h3>
      <p>
        Pour l'admin national seulement : écrivez le message sur la page « Messages ». Toutes les
        personnes connectées le voient.
      </p>
    </section>

    <section id="comptes" aria-labelledby="comptes-titre">
      <h2 id="comptes-titre">Pour gérer les comptes</h2>
      <p>
        Le menu « Comptes » s'affiche pour les admins nationaux et régionaux. Un admin national voit
        tous les comptes. Un admin régional voit les référents des réseaux de ses régions.
      </p>

      <h3>Voir la liste des comptes</h3>
      <ol>
        <li>Cliquez sur « Comptes » en haut de l'écran.</li>
        <li>
          Le tableau montre le nom, l'adresse e-mail, le rôle, les régions ou les réseaux et l'état
          de chaque compte, 10 par page.
        </li>
        <li v-if="parityEnabled">
          Pour retrouver quelqu'un, écrivez son prénom, son nom ou son adresse e-mail dans « Rechercher un
          compte », puis cliquez sur « Rechercher ». Les accents et les majuscules ne comptent pas.
          Laissez le champ vide pour revoir tous les comptes.
        </li>
      </ol>

      <h3>Créer un compte</h3>
      <ol>
        <li>Dans la liste des comptes, cliquez sur « Créer un compte ».</li>
        <li>Remplissez le prénom, le nom et l'adresse e-mail.</li>
        <li>
          Admin national : choisissez le rôle global. Pour un admin régional, cochez au moins une
          région.
        </li>
        <li>
          Pour un référent : tapez le début du nom d'un réseau, puis cliquez sur « Ajouter ». Un
          admin régional doit choisir au moins un réseau de ses régions.
        </li>
        <li>Cliquez sur « Créer le compte ».</li>
        <li>
          Un mot de passe temporaire s'affiche une seule fois. Cliquez sur « Copier le mot de passe
          » et donnez-le à la personne. Il est valable 7 jours. À sa première connexion, la personne
          choisit son propre mot de passe.
        </li>
      </ol>
      <p>Si l'adresse e-mail est déjà utilisée, un message le dit : le compte existe déjà.</p>

      <h3>Modifier un compte</h3>
      <ol>
        <li>Dans la liste des comptes, cliquez sur le nom de la personne.</li>
        <li>
          Changez les champs, puis cliquez sur « Enregistrer ».
          <template v-if="parityEnabled">
            Le téléphone est facultatif : videz le champ pour l'effacer.
          </template>
        </li>
        <li>Un message confirme : « Modifications enregistrées ».</li>
      </ol>
      <p>
        Seul un admin national change le rôle global et les régions. Personne ne change son propre
        rôle.
      </p>

      <h3>Désactiver, remettre un mot de passe, supprimer</h3>
      <p>
        Ces boutons sont sous le formulaire du compte. Ils ne s'affichent pas pour votre compte.
      </p>
      <ul>
        <li>
          <strong>Désactiver le compte</strong> : la personne ne peut plus se connecter. Vous pouvez
          la réactiver ensuite. Un compte désactivé par un admin national est réactivé par un admin
          national.
        </li>
        <li>
          <strong>Remettre un mot de passe temporaire</strong> : un nouveau mot de passe s'affiche
          une seule fois. Copiez-le et donnez-le à la personne.
        </li>
        <li>
          <strong>Supprimer définitivement</strong> (admin national seulement) : une fenêtre
          explique la conséquence. Cochez « J'ai compris », puis confirmez. On ne peut pas annuler.
          Pour arrêter un compte sans le perdre, désactivez-le.
        </li>
      </ul>
    </section>

    <section v-if="parityEnabled" id="pages" aria-labelledby="pages-titre">
      <h2 id="pages-titre">Écrire les pages d'information</h2>
      <p>Pour l'admin national seulement.</p>
      <ol>
        <li>En bas de l'écran, cliquez sur « Pages d'information ».</li>
        <li>
          Pour ajouter une page, cliquez sur « Créer une page ». Pour changer le texte de l'accueil,
          cliquez sur « Modifier le texte d'accueil ». Pour les mentions légales, cliquez sur «
          Modifier les mentions légales ». Pour changer une autre page, ouvrez-la, puis cliquez sur
          « Modifier cette page ».
        </li>
        <li>
          Écrivez le titre et le texte. Pour mettre en forme, sélectionnez du texte, puis cliquez
          sur un bouton : gras, titre, liste, lien.
        </li>
        <li>Cliquez sur « Enregistrer ». La page est tout de suite visible par tout le monde.</li>
        <li>
          Pour supprimer, cliquez sur « Supprimer la page », puis sur « Supprimer définitivement ».
          Si vous supprimez le texte d'accueil, le texte d'origine revient.
        </li>
      </ol>
      <p>
        Au clavier : la touche Tab sort du texte. Les boutons de mise en forme sont avant le texte.
      </p>
    </section>

    <section v-if="parityEnabled" id="journal" aria-labelledby="journal-titre">
      <h2 id="journal-titre">Voir le journal des actions</h2>
      <p>Pour l'admin national seulement.</p>
      <ol>
        <li>Cliquez sur « Journal » en haut de l'écran (dans le menu sur téléphone).</li>
        <li>
          Vous voyez les 1024 dernières actions, la plus récente d'abord, groupées par jour : heure,
          action, réseau ou compte concerné, auteur.
        </li>
        <li>Cliquez sur un réseau ou un compte pour l'ouvrir.</li>
      </ol>
    </section>

    <section v-if="parityEnabled" id="support" aria-labelledby="support-titre">
      <h2 id="support-titre">Aider une personne (support)</h2>
      <p>Pour l'admin national seulement. Vous voyez Solalim comme la personne la voit.</p>
      <ol>
        <li>Cliquez sur « Comptes » en haut de l'écran, puis ouvrez le compte de la personne.</li>
        <li>
          Cliquez sur « Voir Solalim comme cette personne ». Un bandeau en haut de l'écran dit que
          vous êtes en session de support.
        </li>
        <li>Lisez les pages. Vous ne pouvez rien changer. La session dure une heure au plus.</li>
        <li>
          Pour finir, cliquez sur « Revenir à mon compte » dans le bandeau. Après une heure,
          connectez-vous de nouveau.
        </li>
      </ol>
      <p>
        Le bouton n'existe pas pour un admin national, un compte désactivé ou un compte qui a un mot
        de passe temporaire. Chaque session de support va dans le journal.
      </p>
    </section>

    <section id="roles" aria-labelledby="roles-titre">
      <h2 id="roles-titre">Qui peut faire quoi ?</h2>
      <p>Chaque personne a un rôle :</p>
      <ul>
        <li>
          <strong>Admin national</strong> : crée, modifie et supprime tous les réseaux. Gère tous
          les comptes.
        </li>
        <li>
          <strong>Admin régional</strong> : crée, modifie et supprime les réseaux de ses régions. Il
          ne peut pas modifier un réseau d'une autre région : la page « Accès refusé » s'affiche.
        </li>
        <li>
          <strong>Référent de réseau</strong> : modifie les réseaux dont il s'occupe (nom,
          descriptions, image, visible). Il ne crée pas et ne supprime pas de réseau, ne change pas
          sa commune et ne le rend pas inactif.
        </li>
        <li><strong>Visiteur</strong> : voit la liste et la présentation des réseaux.</li>
      </ul>
      <p>
        Si une page affiche « Accès refusé », votre rôle ne permet pas cette action. Demandez à un
        administrateur de votre région.
      </p>
      <p>Cette page d'aide sera complétée à chaque nouvelle fonction.</p>
    </section>
  </div>
</template>

<style scoped>
  .help {
    max-width: 48rem;
    margin: 0 auto;
    font-size: var(--font-size-md);
    line-height: var(--line-height-base);
    color: var(--color-text);
  }

  section {
    margin-top: var(--space-8);
  }

  h3 {
    margin-top: var(--space-6);
  }

  li {
    margin-bottom: var(--space-2);
  }

  a {
    color: var(--color-primary);
    text-decoration: underline;
  }
</style>
