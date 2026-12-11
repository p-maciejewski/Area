from rest_framework import serializers

from .models import Node


class NodeTypeSerializer(serializers.Serializer):
    service = serializers.CharField()
    action = serializers.CharField()
    kind = serializers.ChoiceField(choices=Node.Kind.choices)
    description = serializers.CharField()
    parameters = serializers.DictField(child=serializers.CharField(), help_text="Name -> description")
    publishes = serializers.DictField(child=serializers.CharField(), help_text="Key -> description")
    needs_subscription = serializers.BooleanField()


# about.json, in the format required by the subject
class AboutNodeSerializer(serializers.Serializer):
    name = serializers.CharField()
    description = serializers.CharField()


class AboutServiceSerializer(serializers.Serializer):
    name = serializers.CharField()
    actions = AboutNodeSerializer(many=True)
    reactions = AboutNodeSerializer(many=True)


class AboutServerSerializer(serializers.Serializer):
    current_time = serializers.IntegerField(help_text="Unix time, in seconds")
    services = AboutServiceSerializer(many=True)


class AboutClientSerializer(serializers.Serializer):
    host = serializers.CharField()


class AboutSerializer(serializers.Serializer):
    client = AboutClientSerializer()
    server = AboutServerSerializer()
